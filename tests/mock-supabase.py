#!/usr/bin/env python3
"""Supabase وهمي للاختبار — بيحاكي Auth + REST + RLS + الفلترة على السيرفر.

    python3 tests/mock-supabase.py 8124

بيقلّد اللي بتعمله supabase/schema.sql:
  • app_state_for_me  → نسخة منقّحة حسب صلاحيات العضو
  • apply_ops         → مراجعة كل عملية على صلاحيات العضو
  • app_state         → قراءة مباشرة للمالك بس (زي RLS)
"""
import base64
import json
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs, unquote

ANON = 'anon-test-key'
ROW = 'row-test'

VIEW_KEYS = ['tx_expense', 'tx_income', 'tx_transfer', 'tx_loan', 'accounts', 'cards', 'reports']
EDIT_KEYS = ['add_txn', 'edit_txn', 'delete_txn', 'edit_accounts', 'edit_cards', 'add_categories']


def seed_db():
    return {
        'version': 1,
        'demo': False,
        'settings': {'currency': 'EGP', 'locale': 'ar-EG'},
        'accounts': [
            {'id': 'acc-cash', 'name': 'خزنة الكاش', 'bank': '—', 'kind': 'cash', 'opening': 5000, 'color': '#0e7c6b'},
            {'id': 'acc-nbe', 'name': 'حساب البنك الأهلي', 'bank': 'NBE', 'kind': 'bank', 'opening': 40000, 'color': '#3c7dd9'},
        ],
        'cards': [
            {'id': 'card-nbe', 'name': 'فيزا الأهلي', 'bank': 'NBE', 'limit': 60000,
             'statementDay': 25, 'dueDay': 10, 'minPercent': 5, 'color': '#3c7dd9', 'installments': []},
        ],
        'parties': [{'id': 'party-1', 'name': 'أحمد'}],
        'categories': [
            {'id': 'cat-food', 'name': 'أكل وشرب', 'kind': 'expense', 'color': '#0e7c6b'},
            {'id': 'cat-bills', 'name': 'فواتير', 'kind': 'expense', 'color': '#d98b3a'},
            {'id': 'inc-salary', 'name': 'راتب', 'kind': 'income', 'color': '#4aa3a3'},
        ],
        'budgets': [{'categoryId': 'cat-food', 'amount': 4500}],
        'transactions': [
            {'id': 't-inc-1', 'type': 'income', 'date': '2026-12-01', 'amount': 28000, 'note': 'راتب الشهر',
             'categoryId': 'inc-salary', 'accountId': 'acc-nbe', 'payKind': 'account', 'qty': 1, 'unitPrice': 28000},
            {'id': 't-exp-1', 'type': 'expense', 'date': '2026-12-03', 'amount': 640, 'note': 'سوبر ماركت',
             'categoryId': 'cat-food', 'accountId': 'acc-cash', 'payKind': 'account', 'qty': 1, 'unitPrice': 640},
            {'id': 't-exp-2', 'type': 'expense', 'date': '2026-12-05', 'amount': 400, 'note': 'اشتراك النت',
             'categoryId': 'cat-bills', 'cardId': 'card-nbe', 'payKind': 'card', 'qty': 1, 'unitPrice': 400},
            {'id': 't-tra-1', 'type': 'transfer', 'date': '2026-12-06', 'amount': 5000, 'note': 'سحب كاش',
             'accountId': 'acc-nbe', 'toAccountId': 'acc-cash'},
            {'id': 't-loan-1', 'type': 'loan', 'date': '2026-12-07', 'amount': 3000, 'note': 'سلفة لأحمد',
             'accountId': 'acc-cash', 'thirdParty': {'name': 'أحمد', 'owed': 3000, 'collected': 0}},
        ],
        'log': [
            {'id': 'log-1', 'at': '2026-12-07T10:00:00.000Z', 'kind': 'txn', 'action': 'سجّل',
             'summary': 'دخل 28,000', 'by': 'owner@test.com'},
        ],
    }


STATE = {
    'users': {
        'owner@test.com': 'owner1234',
        'viewer@test.com': 'viewer1234',
        'editor@test.com': 'editor1234',
    },
    'members': {
        'owner@test.com': {'role': 'owner', 'perms': {}},
        'viewer@test.com': {'role': 'member', 'perms': {'tx_expense': True}},
        'editor@test.com': {'role': 'member', 'perms': {'tx_expense': True, 'add_txn': True}},
    },
    'tokens': {},
    'app_state': {ROW: {'data': seed_db(), 'updated_at': '2026-12-08T00:00:00Z', 'owner_email': 'owner@test.com'}},
    'requests': [],
}


def b64(obj):
    raw = json.dumps(obj, separators=(',', ':')).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip('=')


def make_token(email):
    tok = b64({'alg': 'HS256', 'typ': 'JWT'}) + '.' + b64({'email': email, 'sub': 'u-' + email, 'exp': int(time.time()) + 3600}) + '.sig'
    STATE['tokens'][tok] = email
    return tok


def effective(role, perms):
    if role == 'owner':
        out = {k: True for k in VIEW_KEYS + EDIT_KEYS}
        out['log'] = True
        out['budgets'] = True
        return out
    if role != 'member':
        return {k: False for k in VIEW_KEYS + EDIT_KEYS}
    p = perms or {}
    out = {k: bool(p.get(k)) for k in VIEW_KEYS + EDIT_KEYS}
    out['accounts'] = bool(p.get('accounts')) and bool(p.get('tx_income'))
    out['log'] = False
    out['budgets'] = False
    return out


def allowed_type(t, p):
    if t == 'expense':
        return bool(p.get('tx_expense'))
    if t == 'income':
        return bool(p.get('tx_income'))
    if t == 'transfer':
        return bool(p.get('tx_transfer'))
    if t == 'cardpay':
        return bool(p.get('tx_transfer')) or bool(p.get('cards'))
    if t in ('loan', 'collect'):
        return bool(p.get('tx_loan'))
    return False


def filter_state(d, p):
    d = d or {}
    out = json.loads(json.dumps(d))
    out['transactions'] = [t for t in d.get('transactions', []) if allowed_type(t.get('type'), p)]
    if not p.get('accounts'):
        out.pop('accounts', None)
    if not p.get('cards'):
        out.pop('cards', None)
        out['transactions'] = [{k: v for k, v in t.items() if k not in ('cardId', 'toCardId')}
                               for t in out['transactions']]
    if not p.get('budgets'):
        out.pop('budgets', None)
    if not (p.get('tx_expense') or p.get('tx_loan')):
        out.pop('parties', None)
    if not p.get('add_categories') and not (p.get('tx_expense') or p.get('tx_income')):
        out.pop('categories', None)
    out.pop('log', None)
    return out


def apply_ops(row, ops, me):
    role = STATE['members'].get(me, {}).get('role')
    p = effective(role, STATE['members'].get(me, {}).get('perms'))
    if role is None:
        return {'ok': False, 'error': 'not_member'}
    if not any(p.get(k) for k in EDIT_KEYS):
        return {'ok': False, 'error': 'read_only'}
    if row not in STATE['app_state']:
        return {'ok': False, 'error': 'no_row'}

    cur = json.loads(json.dumps(STATE['app_state'][row]['data']))
    acts = []

    def find(tid, coll='transactions'):
        for x in cur.get(coll, []):
            if x.get('id') == tid:
                return x
        return None

    for o in ops or []:
        op = o.get('op')

        if op == 'txn_add':
            if not p.get('add_txn'):
                return {'ok': False, 'error': 'add_txn'}
            t = o.get('txn') or {}
            if not allowed_type(t.get('type'), p):
                return {'ok': False, 'error': 'type'}
            cur.setdefault('transactions', []).append(t)

        elif op == 'txn_update':
            if not p.get('edit_txn'):
                return {'ok': False, 'error': 'edit_txn'}
            old = find(o.get('id'))
            if not old:
                return {'ok': False, 'error': 'not_found'}
            if not allowed_type(old.get('type'), p):
                return {'ok': False, 'error': 'type'}
            new = dict(old)
            new.update(o.get('patch') or {})
            if not allowed_type(new.get('type'), p):
                return {'ok': False, 'error': 'type'}
            cur['transactions'] = [new if x.get('id') == o.get('id') else x for x in cur['transactions']]

        elif op == 'txn_delete':
            if not p.get('delete_txn'):
                return {'ok': False, 'error': 'delete_txn'}
            old = find(o.get('id'))
            if not old:
                return {'ok': False, 'error': 'not_found'}
            if not allowed_type(old.get('type'), p):
                return {'ok': False, 'error': 'type'}
            cur['transactions'] = [x for x in cur['transactions'] if x.get('id') != o.get('id')]

        elif op == 'collect':
            if not (p.get('add_txn') and p.get('edit_txn')):
                return {'ok': False, 'error': 'collect'}
            ref = find(o.get('refTxnId'))
            if not ref:
                return {'ok': False, 'error': 'not_found'}
            tp = ref.setdefault('thirdParty', {})
            tp['collected'] = o.get('newCollected') or 0
            if o.get('txn'):
                cur['transactions'].append(o['txn'])

        elif op == 'account_add':
            if not p.get('edit_accounts'):
                return {'ok': False, 'error': 'edit_accounts'}
            cur.setdefault('accounts', []).append(o.get('account'))

        elif op == 'account_update':
            if not p.get('edit_accounts'):
                return {'ok': False, 'error': 'edit_accounts'}
            cur['accounts'] = [dict(x, **(o.get('patch') or {})) if x.get('id') == o.get('id') else x
                               for x in cur.get('accounts', [])]

        elif op == 'account_delete':
            if not p.get('edit_accounts'):
                return {'ok': False, 'error': 'edit_accounts'}
            rid = o.get('id')
            cur['accounts'] = [x for x in cur.get('accounts', []) if x.get('id') != rid]
            cur['transactions'] = [x for x in cur.get('transactions', [])
                                   if x.get('accountId') != rid and x.get('toAccountId') != rid]

        elif op == 'card_add':
            if not p.get('edit_cards'):
                return {'ok': False, 'error': 'edit_cards'}
            cur.setdefault('cards', []).append(o.get('card'))

        elif op == 'card_update':
            if not p.get('edit_cards'):
                return {'ok': False, 'error': 'edit_cards'}
            cur['cards'] = [dict(x, **(o.get('patch') or {})) if x.get('id') == o.get('id') else x
                            for x in cur.get('cards', [])]

        elif op == 'card_delete':
            if not p.get('edit_cards'):
                return {'ok': False, 'error': 'edit_cards'}
            rid = o.get('id')
            cur['cards'] = [x for x in cur.get('cards', []) if x.get('id') != rid]
            cur['transactions'] = [x for x in cur.get('transactions', [])
                                   if x.get('cardId') != rid and x.get('toCardId') != rid]

        elif op == 'category_add':
            if not p.get('add_categories'):
                return {'ok': False, 'error': 'add_categories'}
            cur.setdefault('categories', []).append(o.get('category'))

        elif op == 'category_delete':
            if not p.get('add_categories'):
                return {'ok': False, 'error': 'add_categories'}
            cur['categories'] = [x for x in cur.get('categories', []) if x.get('id') != o.get('id')]

        elif op == 'party_add':
            if not (p.get('add_txn') or p.get('edit_txn')):
                return {'ok': False, 'error': 'party'}
            cur.setdefault('parties', []).append(o.get('party'))

        elif op == 'party_delete':
            if not (p.get('add_txn') or p.get('edit_txn')):
                return {'ok': False, 'error': 'party'}
            cur['parties'] = [x for x in cur.get('parties', []) if x.get('id') != o.get('id')]

        else:
            return {'ok': False, 'error': 'unknown_op'}

        if o.get('action'):
            acts.append({
                'id': 'log-' + str(int(time.time() * 1000)) + '-' + str(len(acts)),
                'at': time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime()),
                'kind': o.get('kind') or 'txn',
                'action': o.get('action'),
                'summary': o.get('summary') or '',
                'by': me,
            })

    if acts:
        cur['log'] = acts + cur.get('log', [])

    STATE['app_state'][row] = {'data': cur, 'updated_at': time.strftime('%Y-%m-%dT%H:%M:%SZ'),
                               'owner_email': STATE['app_state'][row].get('owner_email')}
    return {'ok': True, 'data': filter_state(cur, p)}


class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        pass

    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'apikey,authorization,content-type,prefer,accept,x-client-info')
        self.send_header('Access-Control-Expose-Headers', 'content-range')

    def out(self, code, payload=None):
        body = b'' if payload is None else json.dumps(payload).encode()
        self.send_response(code)
        self.cors()
        if body:
            self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if body:
            self.wfile.write(body)

    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if not n:
            return None
        try:
            return json.loads(self.rfile.read(n).decode() or 'null')
        except Exception:
            return None

    def who(self):
        auth = self.headers.get('Authorization') or ''
        if auth.lower().startswith('bearer '):
            return STATE['tokens'].get(auth[7:].strip())
        return None

    def me_perms(self):
        em = self.who()
        m = STATE['members'].get(em or '')
        if not m:
            return None, None
        return m.get('role'), effective(m.get('role'), m.get('perms'))

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.send_header('Content-Length', '0')
        self.end_headers()

    def do_PUT(self):
        u = urlparse(self.path)
        data = self.body()
        STATE['requests'].append(('PUT', self.path, self.who()))
        if u.path == '/auth/v1/user':
            em = self.who()
            if not em:
                return self.out(401, {'message': 'invalid token'})
            if data.get('password'):
                STATE['users'][em] = data['password']
                STATE.setdefault('password_changes', []).append(em)
            return self.out(200, {'id': 'u-' + em, 'email': em})
        return self.out(404, {'message': 'not found'})

    def do_GET(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        STATE['requests'].append(('GET', self.path, self.who()))

        if u.path == '/auth/v1/user':
            em = self.who()
            if not em:
                return self.out(401, {'message': 'invalid token'})
            return self.out(200, {'id': 'u-' + em, 'email': em, 'aud': 'authenticated'})

        if u.path == '/__state':
            return self.out(200, {
                'members': STATE['members'],
                'recoveries': STATE.get('recoveries', []),
                'password_changes': STATE.get('password_changes', []),
                'users': STATE['users'],
                'app_state': STATE['app_state'],
                'requests': STATE['requests'][-60:],
            })

        if u.path == '/rest/v1/app_members':
            em = self.who()
            if not em:
                return self.out(401, {'message': 'no token'})
            me = em.lower()
            role, _ = self.me_perms()
            rows = [{'email': e, 'role': m['role'], 'perms': m.get('perms') or {},
                     'created_at': '2026-01-01T00:00:00Z'} for e, m in STATE['members'].items()]
            if 'email' in q:
                want = unquote(q['email'][0].replace('eq.', '')).lower()
                rows = [r for r in rows if r['email'].lower() == want]
            if role != 'owner':
                rows = [r for r in rows if r['email'].lower() == me]
            return self.out(200, rows)

        if u.path == '/rest/v1/app_state':
            # RLS: قراءة مباشرة للمالك بس — العضو بياخد نسخة منقّحة من الدالة
            role, _ = self.me_perms()
            if role != 'owner':
                return self.out(403, {'code': '42501', 'message': 'permission denied for table app_state'})
            rid = unquote((q.get('id') or [''])[0].replace('eq.', ''))
            row = STATE['app_state'].get(rid)
            if not row:
                return self.out(200, [])
            return self.out(200, [{'data': row['data'], 'updated_at': row['updated_at']}])

        return self.out(404, {'message': 'not found'})

    def do_PATCH(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        data = self.body() or {}
        STATE['requests'].append(('PATCH', self.path, self.who()))
        if u.path == '/rest/v1/app_members':
            role, _ = self.me_perms()
            if role != 'owner':
                return self.out(403, {'message': 'rls'})
            want = unquote((q.get('email') or [''])[0].replace('eq.', '')).lower()
            m = STATE['members'].get(want)
            if not m:
                return self.out(404, {'message': 'not found'})
            if m['role'] == 'owner':
                return self.out(403, {'message': 'cannot change owner'})
            if 'perms' in data:
                m['perms'] = data['perms'] or {}
            return self.out(204)
        return self.out(404, {'message': 'not found'})

    def do_POST(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        data = self.body()
        STATE['requests'].append(('POST', self.path, self.who()))

        # ---------- استعادة كلمة السر ----------
        if u.path == '/auth/v1/recover':
            em = (data.get('email') or '').strip().lower()
            STATE.setdefault('recoveries', []).append({'email': em, 'at': time.time(), 'body_keys': sorted(list(data.keys())), 'redirect_to': data.get('redirect_to') or ''})
            # نفس الرد دايماً — سواء الإيميل موجود أو لأ
            return self.out(200, {})


        # ---------- auth ----------
        if u.path == '/auth/v1/token':
            grant = (q.get('grant_type') or [''])[0]
            data = data or {}
            if grant == 'password':
                em = (data.get('email') or '').strip().lower()
                if STATE['users'].get(em) != (data.get('password') or ''):
                    return self.out(400, {'error': 'invalid_grant', 'error_description': 'Invalid login credentials'})
                return self.out(200, {'access_token': make_token(em), 'token_type': 'bearer',
                                      'expires_in': 3600, 'refresh_token': 'r-' + em,
                                      'user': {'id': 'u-' + em, 'email': em}})
            if grant == 'refresh_token':
                rt = data.get('refresh_token') or ''
                em = rt[2:] if rt.startswith('r-') else ''
                if em not in STATE['users']:
                    return self.out(400, {'error': 'invalid_grant', 'error_description': 'Invalid Refresh Token'})
                return self.out(200, {'access_token': make_token(em), 'token_type': 'bearer',
                                      'expires_in': 3600, 'refresh_token': rt,
                                      'user': {'id': 'u-' + em, 'email': em}})
            return self.out(400, {'error': 'unsupported_grant_type'})

        if u.path == '/auth/v1/signup':
            em = ((data or {}).get('email') or '').strip().lower()
            if em in STATE['users']:
                return self.out(400, {'error': 'user_already_exists', 'msg': 'User already registered'})
            STATE['users'][em] = (data or {}).get('password') or ''
            return self.out(200, {'id': 'u-' + em, 'email': em, 'confirmation_sent_at': 'now'})

        if u.path == '/auth/v1/logout':
            return self.out(204)

        # ---------- rpc ----------
        if u.path == '/rest/v1/rpc/claim_owner':
            em = self.who()
            if not em:
                return self.out(401, {'message': 'no token'})
            if any(m['role'] == 'owner' for m in STATE['members'].values()):
                return self.out(200, 'taken')
            STATE['members'][em.lower()] = {'role': 'owner', 'perms': {}}
            return self.out(200, 'ok')

        if u.path == '/rest/v1/rpc/app_state_for_me':
            role, p = self.me_perms()
            if role is None:
                return self.out(200, None)
            row = STATE['app_state'].get((data or {}).get('p_row') or '')
            if not row:
                return self.out(200, None)
            if role == 'owner':
                return self.out(200, row['data'])
            return self.out(200, filter_state(row['data'], p))

        if u.path == '/rest/v1/rpc/apply_ops':
            em = self.who()
            if not em:
                return self.out(401, {'message': 'no token'})
            res = apply_ops((data or {}).get('p_row') or '', (data or {}).get('p_ops') or [], em.lower())
            return self.out(200, res)

        # ---------- members ----------
        if u.path == '/rest/v1/app_members':
            role, _ = self.me_perms()
            if role != 'owner':
                return self.out(403, {'code': '42501', 'message': 'new row violates row-level security policy'})
            rows = data if isinstance(data, list) else [data]
            out = []
            for r in rows:
                e = (r.get('email') or '').lower()
                if e in STATE['members']:
                    return self.out(409, {'code': '23505', 'message': 'duplicate key value'})
                STATE['members'][e] = {'role': r.get('role') or 'member', 'perms': r.get('perms') or {}}
                out.append({'email': e, 'role': STATE['members'][e]['role']})
            return self.out(201, out)

        # ---------- state (المالك بس، زي RLS) ----------
        if u.path == '/rest/v1/app_state':
            role, _ = self.me_perms()
            if role != 'owner':
                return self.out(403, {'code': '42501',
                                      'message': 'new row violates row-level security policy for table "app_state"'})
            rows = data if isinstance(data, list) else [data]
            for r in rows:
                STATE['app_state'][r.get('id')] = {
                    'data': r.get('data'),
                    'updated_at': r.get('updated_at') or time.strftime('%Y-%m-%dT%H:%M:%SZ'),
                    'owner_email': (r.get('owner_email') or self.who()).lower(),
                }
            return self.out(201, None)

        return self.out(404, {'message': 'not found'})

    def do_DELETE(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        STATE['requests'].append(('DELETE', self.path, self.who()))
        if u.path == '/rest/v1/app_members':
            role, _ = self.me_perms()
            if role != 'owner':
                return self.out(403, {'message': 'rls'})
            want = unquote((q.get('email') or [''])[0].replace('eq.', '')).lower()
            m = STATE['members'].get(want)
            if m and m['role'] == 'owner':
                return self.out(403, {'message': 'cannot delete owner'})
            STATE['members'].pop(want, None)
            return self.out(204)
        return self.out(404, {'message': 'not found'})


if __name__ == '__main__':
    port = int(sys.argv[1] if len(sys.argv) > 1 else 8124)
    ThreadingHTTPServer(('127.0.0.1', port), H).serve_forever()
