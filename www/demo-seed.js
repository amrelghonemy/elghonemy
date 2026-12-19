/* بيانات تجريبية مؤقتة — تُحمَّل أول مرة فقط لو مفيش بيانات محفوظة.
   لإزالتها نهائياً: امسح هذا الملف وسطر <script src="demo-seed.js"> من index.html،
   أو غيّر DEMO_SEED_ENABLED في app.js إلى false. */
window.ELGHONEMY_DEMO = {
  families: [
    {
      id: 'demo-fam-noor', createdAt: 1766000000001,
      name: 'أسرة النور', address: '١٢ شارع التحرير، الدقي، الجيزة',
      phones: [
        { number: '01012345678', label: 'المحفظة' },
        { number: '01123456789', label: 'الزوجة' }
      ],
      lat: 30.038400, lng: 31.201600, monthlyAid: 300
    },
    {
      id: 'demo-fam-amal', createdAt: 1766000000002,
      name: 'أسرة الأمل', address: '٧ شارع فيصل، الهرم، الجيزة',
      phones: [
        { number: '01234567890', label: 'صاحب البيت' }
      ],
      lat: 29.994200, lng: 31.174800, monthlyAid: 500
    },
    {
      id: 'demo-fam-rahma', createdAt: 1766000000003,
      name: 'أسرة الرحمة', address: '٣ عمارات العبور، صلاح سالم، القاهرة',
      phones: [
        { number: '01098765432', label: 'الابن' },
        { number: '01555667788', label: 'الجار' }
      ],
      lat: 30.006100, lng: 31.317200, monthlyAid: null
    },
    {
      id: 'demo-fam-salam', createdAt: 1766000000004,
      name: 'أسرة السلام', address: '٢١ شارع سليم الأول، الزيتون، القاهرة',
      phones: [
        { number: '01111222333', label: 'كاش' },
        { number: '01000999888', label: 'الأخ' }
      ],
      lat: 30.103500, lng: 31.312200, monthlyAid: 250
    },
    {
      id: 'demo-fam-khair', createdAt: 1766000000005,
      name: 'أسرة الخير', address: '٥ شارع عبد العزيز، شبرا، القاهرة',
      phones: [
        { number: '01222333444', label: 'المحفظة' }
      ],
      lat: 30.086600, lng: 31.246100, monthlyAid: 400
    },
    {
      id: 'demo-fam-baraka', createdAt: 1766000000006,
      name: 'أسرة البركة', address: 'شارع المستشفى، إمبابة، الجيزة',
      phones: [],
      lat: null, lng: null, monthlyAid: null
    }
  ],
  aids: [
    { id: 'demo-aid-01', familyId: 'demo-fam-noor', type: 'money', amount: 150, details: '', description: '', date: '2026-12-19', createdAt: 1766100000001 },
    { id: 'demo-aid-02', familyId: 'demo-fam-amal', type: 'money', amount: 300, details: '', description: '', date: '2026-12-18', createdAt: 1766100000002 },
    { id: 'demo-aid-03', familyId: 'demo-fam-rahma', type: 'money', amount: 500, details: '', description: '', date: '2026-12-17', createdAt: 1766100000003 },
    { id: 'demo-aid-04', familyId: 'demo-fam-salam', type: 'other', amount: null, details: '', description: 'كرتونة مواد غذائية', date: '2026-12-16', createdAt: 1766100000004 },
    { id: 'demo-aid-05', familyId: 'demo-fam-noor', type: 'meals', amount: null, details: 'فراخ، رز', description: '', date: '2026-12-15', createdAt: 1766100000005 },
    { id: 'demo-aid-06', familyId: 'demo-fam-khair', type: 'money', amount: 200, details: '', description: '', date: '2026-12-14', createdAt: 1766100000006 },
    { id: 'demo-aid-07', familyId: 'demo-fam-baraka', type: 'other', amount: null, details: '', description: 'أدوية شهرية', date: '2026-12-13', createdAt: 1766100000007 },
    { id: 'demo-aid-08', familyId: 'demo-fam-amal', type: 'meals', amount: null, details: 'دواجن وأرز', description: '', date: '2026-12-12', createdAt: 1766100000008 },
    { id: 'demo-aid-09', familyId: 'demo-fam-khair', type: 'meals', amount: null, details: '', description: '', date: '2026-12-11', createdAt: 1766100000009 },
    { id: 'demo-aid-10', familyId: 'demo-fam-noor', type: 'other', amount: null, details: '', description: 'بطانية شتوية', date: '2026-12-10', createdAt: 1766100000010 }
  ]
};
