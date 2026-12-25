/* إعدادات التطبيق
   ------------------------------------------------------------
   اللينك والمفتاح العام بتوع قاعدة البيانات. المفتاح ده آمن إنه يبقى
   في المتصفح — الصلاحيات كلها محمية على السيرفر (RLS).
*/
window.APP_CONFIG = {
  appName: 'مصاريفي',
  currency: 'ج.م',
  locale: 'ar-EG',
  storage: {
    mode: 'supabase',
    supabaseUrl: 'https://vkjndsfcerqplbclttnk.supabase.co',
    supabaseAnonKey: 'sb_publishable_9kO1Iiqek8aTAS7xHzuyAw_CtK-3gCe',
    table: 'app_state',
    rowId: 'row-kiohrg16dslczp7lqxej13ut'
  }
};
