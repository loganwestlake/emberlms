// Ember demo: a fictional school district, generated fresh in the visitor's browser.
// Every person, school and record here is invented. Nothing is sent to a server.
window.EmberDemoSeed = function () {
  const now = Date.now(), DAY = 864e5;
  const ts = ms => ({ __ts: ms });
  const pad = n => String(n).padStart(2, '0');
  const iso = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const hm = ms => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const today = iso(now);
  const sy = (() => { const d = new Date(); return d.getMonth() >= 6 ? d.getFullYear() + 1 : d.getFullYear(); })(); // school year end
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = a => a[Math.floor(rnd() * a.length)];
  const E = [], put = (path, data) => E.push([path, data]);
  const accounts = [];
  const PW = 'demo1234';
  const T = 'tenants/maplewood';
  const acct = (uid, email, name) => accounts.push({ uid, email, password: PW, displayName: name });
  const uname = (slug, u, uid, email, kind, extra = {}) => put(`usernames/${slug}~${u}`, { slug, username: u, uid, email, kind, createdAt: ts(now - 30 * DAY), ...extra });

  // ── District and schools ──
  put('districts/riverside', { name: 'Riverside County Schools', adminUids: ['d_admin'] });
  put('districts/riverside/policy/passes', { dailyLimit: 6, maxMinutes: 15, enforced: [] });
  put(T, { type: 'school', name: 'Maplewood High School', districtId: 'riverside', ownerUid: 'a_brooks', joinCode: 'MPL4X7', createdAt: ts(now - 200 * DAY) });
  put('tenants/cedar', { type: 'school', name: 'Cedar Ridge Middle School', districtId: 'riverside', ownerUid: 'a_ortiz', joinCode: 'CDR8K2', createdAt: ts(now - 200 * DAY) });
  acct('d_admin', 'demo.district@riverside.demo', 'Jordan Ellis');
  uname('_district', 'demo.district', 'd_admin', 'demo.district@riverside.demo', 'district', { district: 'riverside' });
  put('userIndex/d_admin', { districtUsername: 'demo.district', district: 'riverside' });

  // ── Staff ──
  const staff = [];
  const addStaff = (uid, first, last, data) => {
    const u = `${first}.${last}`.toLowerCase(), email = `${u}@maplewood.emberlms.local`, name = `${first} ${last}`;
    put(`${T}/users/${uid}`, { userId: uid, username: u, email, displayName: name, createdAt: ts(now - 120 * DAY), ...data });
    acct(uid, email, name); uname('maplewood', u, uid, email, 'staff'); put(`userIndex/${uid}`, { tenants: ['maplewood'] });
    staff.push({ uid, name, ...data });
  };
  addStaff('a_brooks', 'Dana', 'Brooks', { role: 'admin', title: 'Principal', phone: '(555) 201-4400', category: 'admin' });
  const SUBJ = [['Maya', 'Alvarez', 'English', ['English 9', 'English 9', 'English 10 Honors', 'Creative Writing', 'English 9', 'English 10', 'Yearbook']],
    ['Sam', 'Okafor', 'Math', ['Algebra 1', 'Algebra 1', 'Geometry', 'Geometry', 'Algebra 2', 'Algebra 2', 'Math Lab']],
    ['Lee', 'Chen', 'Science', ['Biology', 'Biology', 'Biology Honors', 'Environmental Science', 'Biology', 'Anatomy', 'Science Lab']],
    ['Rosa', 'Diaz', 'History', ['World History', 'World History', 'US History', 'US History', 'Government', 'Economics', 'AP US History']],
    ['Ben', 'Walsh', 'Spanish', ['Spanish 1', 'Spanish 1', 'Spanish 2', 'Spanish 2', 'Spanish 3', 'Spanish 1', 'Spanish 4']],
    ['Priya', 'Nair', 'Chemistry', ['Chemistry', 'Chemistry', 'Physical Science', 'Physical Science', 'Chemistry Honors', 'Physics', 'Physics']],
    ['Omar', 'Haddad', 'PE', ['PE', 'PE', 'Health', 'PE', 'Weight Training', 'PE', 'Team Sports']],
    ['Grace', 'Kim', 'Art', ['Art 1', 'Art 1', 'Ceramics', 'Digital Art', 'Art 2', 'Photography', 'Art 1']]];
  const P = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
  const GRADS = ['grad-amber', 'grad-violet', 'grad-teal', 'grad-rose', 'grad-blue', 'grad-green'];
  const sections = {}; P.forEach(p => { sections[p] = []; });
  const courses = {};
  SUBJ.forEach(([first, last, dept, titles], i) => {
    const uid = `t_${last.toLowerCase()}`, room = String(101 + i * 2);
    addStaff(uid, first, last, { role: 'teacher', title: `${dept} teacher`, category: 'teacher', room });
    P.forEach((p, k) => {
      const cid = `${last.toLowerCase()}_${p}`;
      const c = { title: titles[k], periodId: p, slot: true, ownerUid: uid, ownerName: `${first} ${last}`, room, published: true, gradient: GRADS[(i + k) % GRADS.length], term: `${sy - 1}–${sy}`, createdAt: ts(now - 100 * DAY) };
      put(`${T}/courses/${cid}`, c); courses[cid] = c; sections[p].push(cid);
    });
  });
  addStaff('s_patel', 'Nina', 'Patel', { role: 'teacher', caps: ['health'], category: 'nurse', title: 'School nurse' });
  addStaff('s_reyes', 'Owen', 'Reyes', { role: 'teacher', caps: ['records'], category: 'office', title: 'Front office manager' });
  addStaff('s_mendez', 'Carla', 'Mendez', { role: 'teacher', caps: ['services', 'records'], category: 'counselor', title: 'School counselor' });
  addStaff('s_lopez', 'Fran', 'Lopez', { role: 'teacher', caps: [], category: 'support', title: 'Food service' });
  addStaff('s_grant', 'Leo', 'Grant', { role: 'teacher', caps: [], category: 'support', title: 'Library / media' });
  addStaff('s_tran', 'Ivy', 'Tran', { role: 'teacher', caps: ['it'], category: 'it', title: 'IT specialist', staffNumber: 'STF-0001' });
  addStaff('s_moore', 'Tess', 'Moore', { role: 'teacher', caps: [], category: 'support', title: 'Transportation' });
  addStaff('s_ford', 'Chris', 'Ford', { role: 'teacher', caps: [], category: 'support', title: 'Athletics' });
  put(`${T}/counters/staffIds`, { n: 1 });

  // ── Students ──
  const FIRST = ['Ava', 'Liam', 'Mia', 'Noah', 'Zoe', 'Eli', 'Ivy', 'Leo', 'Nora', 'Owen', 'Ruby', 'Finn', 'Maya', 'Luca', 'Ella', 'Jack', 'Lily', 'Sam', 'Aria', 'Kai', 'Isla', 'Theo', 'Hazel', 'Milo'];
  const LAST = ['Johnson', 'Martinez', 'Nguyen', 'Brown', 'Patel', 'Garcia', 'Lee', 'Wilson', 'Clark', 'Lopez', 'Young', 'Hill', 'Scott', 'Adams', 'Baker', 'Rivera', 'Turner', 'Ward', 'Price', 'Hughes', 'Foster', 'Hayes', 'Bell', 'Reed'];
  const counts = { 9: 0, 10: 0, 11: 0, 12: 0 };
  const students = [];
  for (let n = 0; n < 48; n++) {
    const first = FIRST[n % 24], last = LAST[(n * 7 + Math.floor(n / 24) * 3) % 24], g = 9 + (n % 4);
    const uid = n === 0 ? 'stu_ava' : `stu_${first.toLowerCase()}_${last.toLowerCase()}`;
    const gy = sy + (12 - g); counts[g]++;
    const u = `${first}.${last}`.toLowerCase(), email = `${u}@maplewood.emberlms.local`;
    let ids = P.map(p => sections[p][(n + P.indexOf(p) * 3) % sections[p].length]);
    if (n === 0) ids = ['alvarez_p1', 'okafor_p2', 'chen_p3', 'diaz_p4', 'walsh_p5', 'nair_p6', 'kim_p7'];
    const needsClasses = n >= 44; // four students for the counselor to schedule
    if (n === 44) ids = []; else if (needsClasses) ids = ids.filter((_, k) => k % 3 !== 1);
    const s = { uid, username: u, firstName: first, lastName: last, displayName: `${first} ${last}`, email, role: 'student', status: 'approved', gradeLevel: String(g), gradYear: gy, studentNumber: `${gy}-${pad(n + 1).padStart(4, '0')}`,
      enrolledCourseIds: ids, tempPassword: PW, lunch: n % 4 === 1 ? 'Free' : n % 7 === 2 ? 'Reduced' : 'Paid', iep: n % 11 === 3, plan504: n % 13 === 5, ell: n % 17 === 6,
      dob: `${sy - 6 - g}-${pad(1 + (n % 12))}-${pad(1 + (n % 27))}`, homeroom: String(101 + (n % 8) * 2), gender: n % 2 ? 'Male' : 'Female',
      contacts: [{ name: `${pick(['Karen', 'David', 'Elena', 'Marcus', 'Julia', 'Tom'])} ${last}`, relation: pick(['Mother', 'Father', 'Guardian']), phone: `(555) 3${pad(n)}-${1000 + n * 37}` }],
      bus: n % 3 ? { transport: 'Bus', am: { bus: String(3 + (n % 5)), route: `R${1 + (n % 5)}`, stop: `${pick(['Oak', 'Elm', 'Pine', 'Main'])} St & ${pick(['1st', '4th', 'Park', 'Lake'])}`, time: `07:${pad(5 + (n % 40))}` }, pm: { bus: String(3 + (n % 5)), route: `R${1 + (n % 5)}`, time: `14:${pad(50 + (n % 9))}` } } : { transport: 'Car rider' },
      createdAt: ts(now - (90 - n) * DAY) };
    if (n === 0) Object.assign(s, { contacts: [{ name: 'Karen Johnson', relation: 'Mother', phone: '(555) 310-2210' }, { name: 'Mark Johnson', relation: 'Father', phone: '(555) 310-8841' }], address: '41 Maple Ave, Riverside', language: 'English', counselor: 'Carla Mendez', locker: 'B-214', lunch: 'Paid', gradYear: gy });
    put(`${T}/students/${uid}`, s); acct(uid, email, s.displayName); uname('maplewood', u, uid, email, 'student');
    students.push(s);
    ids.forEach(cid => put(`${T}/courses/${cid}/enrollments/${uid}`, { studentId: uid, studentName: s.displayName, username: u, enrolledAt: ts(now - 80 * DAY) }));
  }
  const ava = students[0], liam = students[1];
  put(`${T}/counters/studentIds`, Object.fromEntries(Object.entries(counts).map(([g, c]) => [`y${sy + 12 - g}`, 48])));

  // ── Parent ──
  put(`${T}/guardians/g_karen`, { userId: 'g_karen', username: 'karen.johnson', name: 'Karen Johnson', displayName: 'Karen Johnson', email: 'karen.johnson@maplewood.emberlms.local', phone: '(555) 310-2210', relationship: 'Mother', createdAt: ts(now - 60 * DAY) });
  put(`${T}/guardianLinks/g_karen_stu_ava`, { guardianUid: 'g_karen', studentUid: 'stu_ava', linkedBy: 'a_brooks', createdAt: ts(now - 60 * DAY) });
  acct('g_karen', 'karen.johnson@maplewood.emberlms.local', 'Karen Johnson'); uname('maplewood', 'karen.johnson', 'g_karen', 'karen.johnson@maplewood.emberlms.local', 'parent');
  put('userIndex/g_karen', { tenants: ['maplewood'] });

  // ── Course content: English 9 (Period 1) ──
  const C1 = `${T}/courses/alvarez_p1`;
  put(`${C1}/modules/m1`, { title: 'Unit 1 · Short stories', position: 1 });
  put(`${C1}/modules/m1/items/i1`, { type: 'page', title: 'Welcome to English 9', position: 1, data: { content: '<h2>Welcome!</h2><p>This unit covers plot, character and theme through four short stories. Bring your notebook every day.</p><ul><li>Reading log due Fridays</li><li>Quiz at the end of each story</li></ul>' } });
  put(`${C1}/modules/m1/items/i2`, { type: 'assignment', title: 'Character analysis essay', position: 2, data: { points: 20, description: '<p>Write 400–600 words on how the main character changes. Use two quotes from the text.</p>', dueDate: ts(now - 2 * DAY) } });
  put(`${C1}/modules/m1/items/i3`, { type: 'quiz', title: 'Story elements quiz', position: 3, data: { points: 3, showAnswers: true, questions: [
    { prompt: 'The turning point of a story is called the…', choices: ['Exposition', 'Climax', 'Resolution', 'Setting'], correct: 1 },
    { prompt: 'A character who opposes the main character is the…', choices: ['Protagonist', 'Narrator', 'Antagonist', 'Foil'], correct: 2 },
    { prompt: 'The central message of a story is its…', choices: ['Theme', 'Tone', 'Plot', 'Mood'], correct: 0 }] } });
  put(`${C1}/modules/m1/items/i4`, { type: 'assignment', title: 'Reading log · week 3', position: 4, data: { points: 10, description: '<p>Log at least 90 minutes of reading.</p>', dueDate: ts(now + 3 * DAY) } });
  put(`${C1}/modules/m2`, { title: 'Unit 2 · Poetry', position: 2 });
  put(`${C1}/modules/m2/items/i5`, { type: 'page', title: 'Poetry vocabulary', position: 1, data: { content: '<p>Stanza, rhyme scheme, meter, imagery, metaphor and simile.</p>' } });
  const p1 = students.filter(s => s.enrolledCourseIds.includes('alvarez_p1'));
  p1.forEach((s, k) => {
    if (k % 5 !== 4) put(`${C1}/submissions/i2_${s.uid}`, { itemId: 'i2', moduleId: 'm1', itemTitle: 'Character analysis essay', itemType: 'assignment', studentId: s.uid, studentName: s.displayName, username: s.username, kind: 'assignment', content: '<p>In the story, the main character begins as…</p>', points: 20, grade: k % 3 === 0 ? null : 14 + (k % 7), feedback: k % 3 === 0 ? '' : 'Good use of quotes.', submittedAt: ts(now - 2 * DAY - k * 36e5) });
    const sc = k % 4 === 0 ? 2 : 3;
    put(`${C1}/submissions/i3_${s.uid}`, { itemId: 'i3', moduleId: 'm1', itemTitle: 'Story elements quiz', itemType: 'quiz', studentId: s.uid, studentName: s.displayName, username: s.username, kind: 'quiz', answers: [1, 2, sc === 3 ? 0 : 3], score: sc, points: 3, grade: sc, autoGraded: true, attempts: 1, submittedAt: ts(now - 4 * DAY) });
  });
  put(`${C1}/announcements/ca1`, { title: 'Essay grades are posted', content: '<p>Check your feedback before Friday.</p>', authorUid: 't_alvarez', authorName: 'Maya Alvarez', createdAt: ts(now - DAY) });

  // ── Attendance: the last five school days ──
  const days = []; for (let d = 0; days.length < 5 && d < 10; d++) { const ms = now - d * DAY, wd = new Date(ms).getDay(); if (wd > 0 && wd < 6) days.push(ms); }
  days.forEach((ms, di) => {
    const date = iso(ms), isToday = date === today;
    Object.keys(courses).forEach((cid, ci) => {
      if (isToday && ci % 6 === 5) return; // a few classes haven't taken attendance yet today
      const roster = students.filter(s => s.enrolledCourseIds.includes(cid)), cnt = { P: 0, T: 0, A: 0, E: 0 };
      roster.forEach((s, si) => {
        const r = rnd(), code = s.uid === 'stu_ava' ? (di === 2 && courses[cid].periodId === 'p1' ? 'T' : 'P') : r < 0.05 ? 'A' : r < 0.08 ? 'T' : r < 0.1 ? 'E' : 'P';
        cnt[code]++;
        put(`${T}/attendance/${date}_${cid}_${s.uid}`, { date, courseId: cid, courseTitle: courses[cid].title, periodId: courses[cid].periodId, studentUid: s.uid, studentName: s.displayName, gradeLevel: s.gradeLevel, code, note: '', takenBy: courses[cid].ownerUid, updatedAt: ts(ms) });
      });
      put(`${T}/attendanceSessions/${date}_${cid}`, { date, courseId: cid, courseTitle: courses[cid].title, periodId: courses[cid].periodId, teacherUid: courses[cid].ownerUid, counts: cnt, total: roster.length, takenBy: courses[cid].ownerUid, takenAt: ts(ms) });
    });
  });

  // ── Announcements ──
  put(`${T}/announcements/an1`, { title: 'Picture day is Thursday', content: '<p>Photos are taken during homeroom. Order forms are at the front office.</p>', authorUid: 'a_brooks', authorName: 'Dana Brooks', authorRole: 'admin', createdAt: ts(now - 2 * DAY) });
  put(`${T}/announcements/an2`, { title: 'Book fair in the library', content: '<p>Open before school and at lunch all week.</p>', authorUid: 's_grant', authorName: 'Leo Grant', authorRole: 'staff', createdAt: ts(now - 3 * DAY) });

  // ── Ember Pass ──
  put(`${T}/sis/passes`, { autoApprove: ['water'], frozen: false, dailyLimit: 6, roomCapacity: 2, escalateAfter: 5, frequentAlert: 5, allowTeacherRules: true, allowTeacherInstant: true, allowTeacherKeepApart: true, showCode: true });
  const s5 = students[5], s9 = students[9];
  put(`${T}/passes/demo_out`, { studentUid: s5.uid, studentName: s5.displayName, date: today, createdBy: s5.uid, createdByName: s5.displayName, createdByRole: 'student', type: 'standard', fromCourseId: 'chen_p3', fromTitle: 'Biology Honors', fromTeacherUid: 't_chen', fromTeacherName: 'Lee Chen', fromRoom: '105', destId: 'restroom', destName: 'Restroom', destKind: '', minutes: 5, status: 'active', startAt: ts(now - 3 * 6e4), approvedBy: 't_chen', approvedByName: 'Lee Chen', createdAt: ts(now - 4 * 6e4) });
  const p1kid = p1.find(s => s.uid !== 'stu_ava') || s9;
  put(`${T}/passes/demo_req`, { studentUid: p1kid.uid, studentName: p1kid.displayName, date: today, createdBy: p1kid.uid, createdByName: p1kid.displayName, createdByRole: 'student', type: 'standard', fromCourseId: 'alvarez_p1', fromTitle: 'English 9', fromTeacherUid: 't_alvarez', fromTeacherName: 'Maya Alvarez', fromRoom: '101', destId: 'library', destName: 'Library / media center', destKind: '', note: 'Return a book', minutes: 15, status: 'pending', createdAt: ts(now - 6e4) });
  put(`${T}/passKeepApart/ka1`, { uids: [students[2].uid, students[3].uid], names: { [students[2].uid]: students[2].displayName, [students[3].uid]: students[3].displayName }, scope: 'destination', note: 'Conflict earlier this year', createdBy: 'a_brooks', createdByName: 'Dana Brooks', createdAt: ts(now - 20 * DAY) });

  // ── Discipline: a reviewed referral shared with the family ──
  const ref = { students: [{ uid: liam.uid, name: liam.displayName }], referrer: 'Maya Alvarez', referrerRole: 'Teacher', grade: liam.gradeLevel, date: iso(now - 3 * DAY), time: '10:20', course: 'English 9', location: 'Classroom', classroomBehaviors: ['Disruption', 'Defiance / non-compliance'], primary: 'Disruption', description: 'Talked over instructions repeatedly after three reminders.', reasons: ['Peer attention'], others: ['None'], injury: 'No',
    classroomActions: ['Verbal warning / behavior correction', 'Parent contact'], 'classroomActions|Parent contact|date': iso(now - 4 * DAY), 'classroomActions|Parent contact|method': 'Phone call', 'classroomActions|Parent contact|who': 'Parent', 'classroomActions|Parent contact|outcome': 'Will talk with him at home.' };
  const office = { officeActions: ['Detention(s)', 'Parent contact / conference'], 'officeActions|Detention(s)|when': 'After school', 'officeActions|Detention(s)|dates': [iso(now - DAY)], 'officeActions|Parent contact / conference|date': iso(now - 2 * DAY), 'officeActions|Parent contact / conference|who': 'Parent', 'officeActions|Parent contact / conference|method': 'Phone call', adminName: 'Dana Brooks', adminDate: iso(now - 2 * DAY), adminPhone: '(555) 201-4400', status: 'Resolved', shareWithFamily: 'Yes', familyNote: 'Thank you for your support at home. He served his detention without any issues.', adminNotes: 'Second referral this term.' };
  put(`${T}/incidents/ref1`, { form: 'referral', referral: ref, office, isConcern: false, familyNotified: true, date: ref.date, type: 'Disruption', location: 'Classroom', studentUids: [liam.uid], studentNames: [liam.displayName], behaviors: ['Disruption', 'Defiance / non-compliance'], severity: 'medium', status: 'resolved', reportedBy: 't_alvarez', reportedByName: 'Maya Alvarez', createdAt: ts(now - 3 * DAY) });
  put(`${T}/incidents/ref2`, { form: 'referral', referral: { ...ref, students: [{ uid: students[7].uid, name: students[7].displayName }], date: today, time: '09:05', primary: 'Cell phone (classroom managed)', classroomBehaviors: ['Cell phone (classroom managed)'], referrer: 'Sam Okafor' }, office: null, isConcern: false, date: today, type: 'Cell phone', location: 'Classroom', studentUids: [students[7].uid], studentNames: [students[7].displayName], severity: 'low', status: 'open', reportedBy: 't_okafor', reportedByName: 'Sam Okafor', createdAt: ts(now - 2 * 36e5) });
  // Ava's family-visible record
  put(`${T}/incidents/ref3`, { form: 'referral', referral: { ...ref, students: [{ uid: 'stu_ava', name: ava.displayName }], date: iso(now - 9 * DAY), primary: 'Tardy (excessive)', classroomBehaviors: ['Tardy (excessive)'], classroomActions: ['Verbal warning / behavior correction'], referrer: 'Lee Chen', course: 'Biology' }, office: { ...office, officeActions: ['Conference / re-teach expectations'], 'officeActions|Conference / re-teach expectations|dates': [iso(now - 8 * DAY)], familyNote: 'Ava met with Mrs. Brooks about getting to class on time.' }, date: iso(now - 9 * DAY), type: 'Tardy (excessive)', location: 'Hallway', studentUids: ['stu_ava'], studentNames: [ava.displayName], severity: 'low', status: 'resolved', reportedBy: 't_chen', reportedByName: 'Lee Chen', createdAt: ts(now - 9 * DAY) });
  put(`${T}/disciplineRecords/ref3_stu_ava`, { incidentId: 'ref3', studentUid: 'stu_ava', studentName: ava.displayName, date: iso(now - 9 * DAY), location: 'Hallway', behavior: 'Tardy (excessive)', behaviors: ['Tardy (excessive)'], actions: 'Conference / re-teach expectations', summary: 'Ava met with Mrs. Brooks about getting to class on time.', status: 'resolved', adminName: 'Dana Brooks', adminPhone: '(555) 201-4400',
    report: { number: 'REF3', date: iso(now - 9 * DAY), time: '10:20', course: 'Biology', location: 'Hallway', grade: ava.gradeLevel, referredBy: 'Lee Chen · Teacher', primary: 'Tardy (excessive)', behaviors: ['Tardy (excessive)'], reasons: [], injury: 'No', injuryNote: '', stepsBefore: [{ action: 'Verbal warning / behavior correction', details: [] }], consequences: [{ action: 'Conference / re-teach expectations', details: [['Date(s)', new Date(now - 8 * DAY).toLocaleDateString()]] }], determination: [], reviewedBy: 'Dana Brooks', reviewedOn: iso(now - 8 * DAY), status: 'Resolved' }, sharedBy: 'a_brooks', sharedAt: ts(now - 8 * DAY) });

  // ── Health office ──
  put(`${T}/health/stu_ava`, { studentUid: 'stu_ava', immStatus: 'Complete', bloodType: 'O+', physician: 'Dr. Ana Ruiz', physicianPhone: '(555) 410-2000', allergies: [{ name: 'Peanuts', severity: 'Life-threatening', reaction: 'Anaphylaxis', epipen: 'Yes' }], medications: [{ name: 'EpiPen 0.3 mg', dose: 'As needed', atSchool: 'Yes' }], conditions: [{ name: 'Seasonal allergies', notes: 'Spring' }], immunizations: [{ name: 'Tdap', dates: [iso(now - 400 * DAY)] }] });
  put(`${T}/health/${students[4].uid}`, { studentUid: students[4].uid, conditions: [{ name: 'Asthma', notes: 'Inhaler in nurse office' }], allergies: [] });
  const visits = [[students[6], '08:55', '09:29', ['Headache'], ['Rest'], 'RETURN CLASS', 'done'], [students[11], '09:40', '10:15', ['Stomach ache', 'Nausea / vomiting'], ['Rest', 'Called parent'], 'SENT HOME', 'done'], [students[14], hm(now - 12 * 6e4), '', ['Injury'], [], '', 'waiting']];
  visits.forEach(([s, ci, out, reasons, tx, disp, status], k) => put(`${T}/clinicVisits/v${k}`, { studentUid: s.uid, studentName: s.displayName, grade: s.gradeLevel, date: today, schoolYear: `${sy - 1}-${sy}`, school: 'Maplewood High School', checkIn: ci, checkInAt: now - (3 - k) * 36e5, inOffice: status === 'done' ? ci : '', timeOut: out, status, referredBy: 'Teacher', referredName: pick(['Mr. Okafor', 'Ms. Diaz']), reasons, treatments: tx, disposition: disp, examinedBy: status === 'done' ? 'Nina Patel' : '', createdBy: 's_patel', createdByName: 'Nina Patel', createdAt: ts(now - (3 - k) * 36e5), log: [{ at: now - (3 - k) * 36e5, by: 's_patel', byName: 'Nina Patel', action: `Checked in at ${ci}` }] }));
  put(`${T}/ihp/ihp1`, { studentUid: students[4].uid, studentName: students[4].displayName, grade: students[4].gradeLevel, plan: 'Asthma', status: 'Active', date: iso(now - 90 * DAY), review: iso(now + 20 * DAY), symptoms: 'Coughing, wheezing, shortness of breath', daily: 'Inhaler before PE', emergency: 'Give 2 puffs of albuterol. Call 911 if no relief in 10 minutes. Call parent.', medications: 'Albuterol inhaler', contact: students[4].contacts[0].name, physician: 'Dr. Ana Ruiz', signed: 'Yes', signedOn: iso(now - 90 * DAY), schoolYear: `${sy - 1}-${sy}`, createdByName: 'Nina Patel', createdAt: ts(now - 90 * DAY), log: [] });
  put(`${T}/medSupply/ms1`, { studentUid: students[4].uid, studentName: students[4].displayName, name: 'Albuterol inhaler', dose: '2 puffs', route: 'Inhaled', schedule: 'As needed (PRN)', count: 4, lowAt: 5, expires: iso(now + 25 * DAY), authorized: 'Yes', createdAt: ts(now - 60 * DAY), log: [] });
  [['MED-0001', 'Ice packs', 'First aid', 12, 5], ['MED-0002', 'Adhesive bandages (box)', 'First aid', 3, 4], ['MED-0003', 'Disposable gloves (box)', 'PPE', 9, 3]].forEach(([n, name, cat, q, low], k) => put(`${T}/inventory/clinic${k}`, { number: n, name, category: cat, qty: q, lowAt: low, area: 'clinic', location: 'Cabinet A', createdAt: ts(now - 40 * DAY), updatedAt: ts(now - 2 * DAY), log: [] }));

  // ── Front office ──
  put(`${T}/pickups/stu_ava`, { studentUid: 'stu_ava', studentName: ava.displayName, people: [{ name: 'Karen Johnson', relation: 'Mother', phone: '(555) 310-2210', idNote: 'Driver license on file', addedAt: now - 60 * DAY, addedByName: 'Owen Reyes' }, { name: 'Mark Johnson', relation: 'Father', phone: '(555) 310-8841', addedAt: now - 60 * DAY, addedByName: 'Owen Reyes' }, { name: 'Ruth Johnson', relation: 'Grandparent', phone: '(555) 310-0071', addedAt: now - 30 * DAY, addedByName: 'Owen Reyes' }], blocked: [], updatedAt: ts(now - 30 * DAY), log: [] });
  put(`${T}/frontOffice/fo1`, { kind: 'Late arrival', studentUid: students[8].uid, studentName: students[8].displayName, grade: students[8].gradeLevel, date: today, time: '08:12', schoolYear: `${sy - 1}-${sy}`, reason: 'Appointment (dental)', excused: 'Yes', by: 'Parent', createdBy: 's_reyes', createdByName: 'Owen Reyes', createdAt: ts(now - 2 * 36e5), log: [] });

  // ── Counseling ──
  put(`${T}/counselingSessions/cs1`, { studentUid: students[3].uid, studentName: students[3].displayName, grade: students[3].gradeLevel, date: iso(now - DAY), time: '13:10', timeOut: '13:35', type: 'College & career', referredBy: 'Self', notes: 'Talked about dual enrollment for next year.', followUp: iso(now + 7 * DAY), schoolYear: `${sy - 1}-${sy}`, createdBy: 's_mendez', createdByName: 'Carla Mendez', createdAt: ts(now - DAY), log: [] });
  Object.assign(students[3], {}); // dual enrollment example below
  const de = E.find(([p]) => p === `${T}/students/${students[3].uid}`)[1];
  de.enrolledCourseIds = de.enrolledCourseIds.filter(id => !/_p6$|_p7$/.test(id));
  de.scheduleExceptions = { p6: { type: 'dual', where: 'Riverside State College', note: 'English Comp I', setBy: 'Carla Mendez', setAt: now - 30 * DAY }, p7: { type: 'early', where: '', note: 'Leaves at 1:05', setBy: 'Carla Mendez', setAt: now - 30 * DAY } };
  de.scheduleType = 'Shortened';

  // ── Devices (IT) ──
  [['Chromebook', 'Dell 3110', 'CB-88412', 'assigned', 'student', 'stu_ava', ava.displayName, ava.studentNumber, `${ava.studentNumber}-1`],
    ['Smart board', 'Promethean ActivPanel 75"', 'PRM-2291', 'assigned', 'room', 't_alvarez', 'Maya Alvarez · Room 101', 'RM-101', 'RM-101-1'],
    ['Laptop', 'Lenovo ThinkPad E14', 'LNV-55120', 'assigned', 'staff', 's_patel', 'Nina Patel', 'STF-0001', 'STF-0001-1'],
    ['Chromebook', 'Dell 3110', 'CB-88413', 'stock', '', '', '', '', ''], ['Chromebook', 'Dell 3110', 'CB-88414', 'stock', '', '', '', '', ''], ['Hotspot', 'Kajeet SmartSpot', 'KJ-1031', 'repair', '', '', '', '', '']]
    .forEach(([type, model, serial, status, kind, uid, name, aid, code], k) => { const number = `IT-${pad(k + 1).padStart(4, '0')}`; put(`${T}/devices/dev${k}`, { type, model, serial, status, number, code: code || number, assignedKind: kind, assignedUid: uid, assignedName: name, assignedId: aid, room: kind === 'room' ? '101' : '', teacherUid: kind === 'room' ? uid : '', assignedAt: kind ? now - 20 * DAY : null, purchased: iso(now - 300 * DAY), warranty: iso(now + 400 * DAY), createdAt: ts(now - 300 * DAY), log: [{ at: now - 300 * DAY, by: 's_tran', byName: 'Ivy Tran', action: `Registered as ${number}` }] }); });
  // nurse's staff ID matches her laptop code
  E.find(([p]) => p === `${T}/users/s_patel`)[1].staffNumber = 'STF-0001';
  E.find(([p]) => p === `${T}/users/s_tran`)[1].staffNumber = 'STF-0002';
  put(`${T}/counters/staffIds`, { n: 2 });

  // ── Library, food, athletics ──
  [['LIB-0001', 'The Outsiders (class set)', 'Book', 28], ['LIB-0002', 'Graphing calculator', 'Calculator', 14], ['LIB-0003', 'Headphones', 'Headphones', 22]].forEach(([n, name, cat, q], k) => put(`${T}/inventory/lib${k}`, { number: n, name, category: cat, qty: q, lowAt: 3, area: 'library', location: 'Circulation desk', createdAt: ts(now - 50 * DAY), updatedAt: ts(now - 5 * DAY), log: [] }));
  put(`${T}/checkouts/co1`, { itemId: 'lib1', itemNumber: 'LIB-0002', itemName: 'Graphing calculator', studentUid: students[10].uid, studentName: students[10].displayName, due: iso(now - DAY), outAt: now - 15 * DAY, outOn: iso(now - 15 * DAY), by: 's_grant', byName: 'Leo Grant' });
  students.slice(0, 12).forEach((s, k) => put(`${T}/lunchAccounts/${s.uid}`, { studentUid: s.uid, studentName: s.displayName, balance: k === 2 ? -3.25 : 5 + k * 2.5, updatedAt: ts(now - DAY) }));
  [['FS-0001', 'Milk cartons', 'Dairy', 180, 50], ['FS-0002', 'Apples', 'Produce', 40, 60]].forEach(([n, name, cat, q, low], k) => put(`${T}/inventory/fs${k}`, { number: n, name, category: cat, qty: q, lowAt: low, area: 'food', location: 'Walk-in cooler', createdAt: ts(now - 20 * DAY), updatedAt: ts(now - DAY), log: [] }));
  // Transportation & athletics
  [['5', 'AM', 'Late arrival', 8, 'Traffic on Route 9'], ['3', 'PM', 'Substitute driver', 0, 'Regular driver out'], ['7', 'AM', 'Inspection', 0, 'Passed monthly check']].forEach(([bus, leg, kind, late, notes], k) => put(`${T}/busLog/bl${k}`, { bus, leg, kind, minutesLate: late || '', notes, date: iso(now - k * DAY), time: leg === 'AM' ? '07:40' : '15:05', schoolYear: `${sy - 1}-${sy}`, createdBy: 's_moore', createdByName: 'Tess Moore', createdAt: ts(now - k * DAY), log: [] }));
  [['TR-0001', 'Spare tires', 'Tires', 4, 2], ['TR-0002', 'First aid kits', 'First aid', 9, 5]].forEach(([n, name, cat, q, low], k) => put(`${T}/inventory/tr${k}`, { number: n, name, category: cat, qty: q, lowAt: low, area: 'transport', location: 'Bus garage', createdAt: ts(now - 30 * DAY), updatedAt: ts(now - 3 * DAY), log: [] }));
  students.filter(s => Number(s.gradeLevel) >= 10).slice(0, 10).forEach((s, k) => put(`${T}/athletes/ath${k}`, { studentUid: s.uid, studentName: s.displayName, grade: s.gradeLevel, sport: k < 5 ? 'Basketball' : 'Soccer', level: k % 3 ? 'Varsity' : 'JV', season: 'Winter', date: iso(now - 40 * DAY), physical: k === 3 ? iso(now - 400 * DAY) : iso(now - 100 * DAY), consent: k === 7 ? 'No' : 'Yes', academic: k === 8 ? 'Probation' : 'Eligible', jersey: String(10 + k), schoolYear: `${sy - 1}-${sy}`, createdBy: 's_ford', createdByName: 'Chris Ford', createdAt: ts(now - 40 * DAY), log: [] }));
  put(`${T}/athleticEvents/ev1`, { sport: 'Basketball', kind: 'Game', date: iso(now + 2 * DAY), time: '18:30', opponent: 'Cedar Hills High', location: 'Home gym', busNeeded: 'No', schoolYear: `${sy - 1}-${sy}`, createdByName: 'Chris Ford', createdAt: ts(now - 5 * DAY), log: [] });
  [['ATH-0001', 'Basketballs', 'Balls', 18, 6], ['ATH-0002', 'Soccer jerseys (set)', 'Uniforms', 2, 1]].forEach(([n, name, cat, q, low], k) => put(`${T}/inventory/ath${k}`, { number: n, name, category: cat, qty: q, lowAt: low, area: 'athletics', location: 'Equipment room', createdAt: ts(now - 30 * DAY), updatedAt: ts(now - 2 * DAY), log: [] }));
  put(`${T}/staffNotes/sn1`, { studentUid: 'stu_ava', studentName: ava.displayName, text: 'Great with technology. Volunteered to help set up the smart board.', tag: 'strength', by: 't_alvarez', byName: 'Maya Alvarez', createdAt: ts(now - 12 * DAY) });

  // ── Cedar Ridge (second school, small) ──
  put('tenants/cedar/users/a_ortiz', { userId: 'a_ortiz', role: 'admin', email: 'luis.ortiz@cedar.emberlms.local', username: 'luis.ortiz', displayName: 'Luis Ortiz', title: 'Principal', category: 'admin' });
  for (let n = 0; n < 10; n++) put(`tenants/cedar/students/c${n}`, { username: `cedar${n}`, displayName: `${FIRST[(n + 5) % 24]} ${LAST[(n + 11) % 24]}`, status: 'approved', gradeLevel: String(6 + (n % 3)), studentNumber: `${sy + 6 - (n % 3)}-${pad(n + 1).padStart(4, '0')}`, enrolledCourseIds: [], createdAt: ts(now - 80 * DAY) });

  // ── Kiosk device for Ms. Alvarez's room ──
  acct('kiosk_demo', 'kroom101@kiosk.emberlms.local', 'Kiosk');
  put('kiosks/kiosk_demo', { slug: 'maplewood', teacherUid: 't_alvarez', teacherName: 'Maya Alvarez', teacherEmail: 'maya.alvarez@maplewood.emberlms.local', label: 'Room 101 Chromebook', createdAt: ts(now - 10 * DAY) });

  return { entries: E, accounts, day: today };
};
