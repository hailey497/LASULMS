// Lightweight client-side LMS app
(function () {
  const STORAGE_USER = 'lms_user';
  const STORAGE_COURSES = 'lms_courses';
  const STORAGE_RESULTS = 'lms_results';

  // Sample courses to seed
  const sampleCourses = [
    { id: 'c1', title: 'Introduction to JavaScript', desc: 'Basics of JS, variables, functions, DOM.', lessons: 8 },
    { id: 'c2', title: 'HTML & CSS Fundamentals', desc: 'Build modern responsive pages.', lessons: 6 },
    { id: 'c3', title: 'Data Structures', desc: 'Arrays, stacks, queues and more.', lessons: 10 }
  ];

  // Seed master admin + student accounts to allow a known master login
  function seedMasterAccounts() {
    // Master admin
    const admins = JSON.parse(localStorage.getItem('lms_admins') || '[]');
    const masterAdminEmail = 'master@lasu.edu';
    const adminExists = admins.find(a => a.email === masterAdminEmail);
    if (!adminExists) {
      admins.unshift({
        name: 'Master Admin',
        firstname: 'Master',
        surname: 'Admin',
        email: masterAdminEmail,
        password: 'MasterAdmin!2025',
        role: 'admin',
        createdAt: Date.now()
      });
      localStorage.setItem('lms_admins', JSON.stringify(admins));
    }

    // Master student
    const students = JSON.parse(localStorage.getItem('lms_students') || '{}');
    const masterMatric = 'MASTER001';
    if (!students[masterMatric]) {
      students[masterMatric] = {
        firstname: 'Master',
        surname: 'Student',
        matric: masterMatric,
        schoolemail: 'master.student@lasu.edu',
        registeredAt: Date.now()
      };
      localStorage.setItem('lms_students', JSON.stringify(students));
    }
  }

  function seedCourses() {
    if (!localStorage.getItem(STORAGE_COURSES)) {
      // assign an ownerEmail to seeded courses (first admin if present)
      const admins = JSON.parse(localStorage.getItem('lms_admins') || '[]');
      const defaultOwner = (admins && admins.length) ? admins[0].email : 'master@lasu.edu';
      const coursesWithOwner = sampleCourses.map(c => Object.assign({}, c, { ownerEmail: defaultOwner }));
      localStorage.setItem(STORAGE_COURSES, JSON.stringify(coursesWithOwner));
    } else {
      // ensure existing courses have ownerEmail (retroactive fix)
      try {
        const existing = JSON.parse(localStorage.getItem(STORAGE_COURSES) || '[]');
        const admins = JSON.parse(localStorage.getItem('lms_admins') || '[]');
        const defaultOwner = (admins && admins.length) ? admins[0].email : 'master@lasu.edu';
        const fixed = existing.map(c => Object.assign({}, c, { ownerEmail: c.ownerEmail || defaultOwner }));
        localStorage.setItem(STORAGE_COURSES, JSON.stringify(fixed));
      } catch (e) { /* ignore malformed */ }
    }
  }

  // Auth helpers
  const lmsAuth = {
    login(username, password, firstname, email) {
      // username: when logging in is usually surname; when signing up it's surname as well
      if (!username) { alert('Please enter a username'); return; }
      const matric = password || '';

      // Signup continuation: firstname provided when user just registered via signupstudentpage
      if (firstname) {
        // ensure students store contains the matric
        // If an email was provided at signup, require a Gmail address
        try {
          if (email && String(email).toLowerCase().indexOf('@gmail.com') === -1) {
            alert('Please sign up using a Gmail address (example@gmail.com).');
            return;
          }
        } catch (e) {}
        const students = JSON.parse(localStorage.getItem('lms_students') || '{}');
        if (!matric) { alert('Please provide matric number'); return; }
        if (!students[matric]) {
          students[matric] = {
            firstname: firstname,
            surname: username,
            matric: matric,
            schoolemail: email || '',
            registeredAt: Date.now()
          };
          localStorage.setItem('lms_students', JSON.stringify(students));
        }
        const name = ((firstname || '') + ' ' + (username || '')).trim();
        const user = { username: matric, firstname: firstname, surname: username, name: name, email: email || '', role: 'student', loggedAt: Date.now() };
        // attach stored photo if the user previously uploaded one
        try {
          const cand = [];
          if (matric) cand.push(`lms_user_photo_${String(matric)}`);
          if (matric) cand.push(`lms_user_photo_${String(matric).toLowerCase()}`);
          if (email) cand.push(`lms_user_photo_${String(email).toLowerCase()}`);
          for (let k of cand) { try { const v = localStorage.getItem(k); if (v) { user.photo = v; break; } } catch(e) {} }
        } catch (e) {}
        localStorage.setItem(STORAGE_USER, JSON.stringify(user));
        window.location.href = 'dashboard.html';
        return;
      }

      // Normal login: require that the matric exists in registered students
      if (!matric) { alert('Please enter matric number'); return; }
      const students = JSON.parse(localStorage.getItem('lms_students') || '{}');
      const stud = students[matric];
      if (!stud) {
        alert('Student not registered. Please sign up first.');
        window.location.href = 'signupstudentpage.html';
        return;
      }
      const fname = stud.firstname || '';
      const surname = stud.surname || username;
      const name = ((fname || '') + ' ' + (surname || '')).trim() || matric;
      const user = { username: matric, firstname: fname, surname: surname, name: name, email: stud.schoolemail || '', role: 'student', loggedAt: Date.now() };
      // attach stored photo if present for this user
      try {
        const cand = [];
        if (matric) cand.push(`lms_user_photo_${String(matric)}`);
        if (matric) cand.push(`lms_user_photo_${String(matric).toLowerCase()}`);
        if (stud && stud.schoolemail) cand.push(`lms_user_photo_${String(stud.schoolemail).toLowerCase()}`);
        for (let k of cand) { try { const v = localStorage.getItem(k); if (v) { user.photo = v; break; } } catch(e) {} }
      } catch (e) {}
      localStorage.setItem(STORAGE_USER, JSON.stringify(user));
      window.location.href = 'dashboard.html';
    },
    // Upload profile picture: saves locally and attempts Supabase storage (graceful fallback)
    uploadProfilePic: async function(file) {
      if (!file) return null;
      // read as dataURL for local fallback
      const dataUrl = await new Promise((res, rej) => {
        try {
          const r = new FileReader();
          r.onload = () => res(r.result);
          r.onerror = (e) => rej(e);
          r.readAsDataURL(file);
        } catch (e) { rej(e); }
      }).catch(e => null);

      // persist locally first (so UI updates immediately)
      try {
        const user = lmsAuth.currentUser && lmsAuth.currentUser();
        const canonicalKey = user && user.username ? `lms_user_photo_${String(user.username).toLowerCase()}` : null;
        if (canonicalKey && dataUrl) localStorage.setItem(canonicalKey, dataUrl);
        try {
          const storedRaw = localStorage.getItem(STORAGE_USER);
          const stored = storedRaw ? JSON.parse(storedRaw) : {};
          if (dataUrl) stored.photo = dataUrl;
          localStorage.setItem(STORAGE_USER, JSON.stringify(stored));
        } catch (e) {}
      } catch (e) {}

      // If Supabase client is available, attempt to upload to storage and persist public URL
      try {
        // prefer fully-initialized client instances; fall back to wrapper rawClient
        let sup = null;
        try {
          if (window.supabase && (window.supabase.from || window.supabase.storage)) sup = window.supabase;
          else if (window.supabaseClient && window.supabaseClient.rawClient) sup = window.supabaseClient.rawClient;
          else if (window.Supabase && (window.Supabase.createClient && window.SupabaseClient)) sup = null; // library only
        } catch(e) { sup = null; }
        // no client available
        if (sup && sup.storage) {
          // try to resolve an auth user id; fall back to session username/email
          let remotePath = null;
          try {
            const uResp = await (sup.auth && sup.auth.getUser ? sup.auth.getUser() : Promise.resolve({ data: { user: null } }));
            const authUser = uResp && uResp.data ? uResp.data.user : null;
            if (authUser && authUser.id) {
              remotePath = `students/${authUser.id}.jpg`;
            } else {
              const sess = lmsAuth.currentUser && lmsAuth.currentUser();
              const idKey = (sess && (sess.username || sess.email)) || ('anon_' + Date.now());
              remotePath = `users/${String(idKey).replace(/[^a-z0-9\-_.]/gi,'_')}.jpg`;
            }
          } catch (e) {
            const sess = lmsAuth.currentUser && lmsAuth.currentUser();
            const idKey = (sess && (sess.username || sess.email)) || ('anon_' + Date.now());
            remotePath = `users/${String(idKey).replace(/[^a-z0-9\-_.]/gi,'_')}.jpg`;
          }

          // upload original file object where possible
          try {
            const up = await sup.storage.from('profile-pics').upload(remotePath, file, { upsert: true });
            console.log('Supabase storage upload response', up);
            if (up && up.error) throw up.error;
            const pub = sup.storage.from('profile-pics').getPublicUrl(remotePath);
            console.log('Supabase getPublicUrl response', pub);
            if (pub && pub.data && pub.data.publicUrl) {
              const publicUrl = pub.data.publicUrl;
              // save publicUrl locally and try to save to students table if we have auth id
              try {
                const sessUser = lmsAuth.currentUser && lmsAuth.currentUser();
                const key = sessUser && sessUser.username ? `lms_user_photo_${String(sessUser.username).toLowerCase()}` : null;
                if (key) localStorage.setItem(key, publicUrl);
                try { const storedRaw = localStorage.getItem(STORAGE_USER); const stored = storedRaw ? JSON.parse(storedRaw) : {}; stored.photo = publicUrl; localStorage.setItem(STORAGE_USER, JSON.stringify(stored)); } catch(e){}
                // if auth user present, attempt to update students table
                try {
                  const uResp = await (sup.auth && sup.auth.getUser ? sup.auth.getUser() : Promise.resolve({ data: { user: null } }));
                  const authUser = uResp && uResp.data ? uResp.data.user : null;
                  if (authUser && authUser.id) {
                    const upd = await sup.from('students').update({ profile_pic: publicUrl }).eq('auth_id', authUser.id);
                    console.log('Supabase students.update response', upd);
                    if (upd && upd.error) {
                      console.warn('Failed updating students.profile_pic', upd.error);
                      try { if (window.showToast) window.showToast('Could not save profile URL to students table', 'error'); } catch(e){}
                    }
                  }
                } catch (e) {}
                // If current session appears to be an admin, and admin_id exists, update admin table too
                try {
                  const sess = lmsAuth.currentUser && lmsAuth.currentUser();
                  const adminId = localStorage.getItem('admin_id');
                  if (sess && sess.role === 'admin' && adminId) {
                    const updAdmin = await sup.from('admins').update({ profile_pic: publicUrl }).eq('id', adminId);
                    console.log('Supabase admins.update response', updAdmin);
                    if (updAdmin && updAdmin.error) {
                      console.warn('Failed updating admins.profile_pic', updAdmin.error);
                      try { if (window.showToast) window.showToast('Could not save profile URL to admins table', 'error'); } catch(e){}
                    }
                  }
                } catch (e) {}
                try { if (window.showToast) window.showToast('Profile picture uploaded', 'success'); } catch(e){}
              } catch (e) {}
              return publicUrl;
            }
          } catch (err) {
            console.warn('Supabase upload error', err);
            // fall through to return dataUrl
          }
        }
      } catch (e) { console.warn('uploadProfilePic supabase check failed', e); }

      return dataUrl;
    },
    // Load profile picture from Supabase (students.profile_pic) using auth user id
    loadProfilePic: async function() {
      try {
        const sup = window.supabase || window.SupabaseClient || null;
        if (!sup || !sup.auth || !sup.from) return null;
        // get current auth user
        const uResp = await (sup.auth.getUser ? sup.auth.getUser() : Promise.resolve({ data: { user: null } }));
        const authUser = uResp && uResp.data ? uResp.data.user : null;
        if (!authUser || !authUser.id) return null;
        const { data, error } = await sup.from('students').select('profile_pic').eq('auth_id', authUser.id).maybeSingle();
        if (error) { console.warn('loadProfilePic supabase query error', error); return null; }
        if (data && data.profile_pic) {
          try {
            // persist locally for faster rehydrate
            const sess = lmsAuth.currentUser && lmsAuth.currentUser();
            const key = sess && (sess.username || sess.email) ? `lms_user_photo_${String((sess.username||sess.email)).toLowerCase()}` : `lms_user_photo_${String(authUser.id)}`;
            try { localStorage.setItem(key, data.profile_pic); } catch(e){}
            try { const storedRaw = localStorage.getItem(STORAGE_USER); const stored = storedRaw ? JSON.parse(storedRaw) : {}; stored.photo = data.profile_pic; localStorage.setItem(STORAGE_USER, JSON.stringify(stored)); } catch(e){}
          } catch (e) {}
          return data.profile_pic;
        }
      } catch (e) { console.warn('loadProfilePic failed', e); }
      return null;
    },
    // Load admin profile picture from Supabase admin table using stored admin_id
    loadAdminPic: async function() {
      try {
        const sup = window.supabase || window.SupabaseClient || null;
        if (!sup || !sup.from) return null;
        // prefer admin_id stored in localStorage
        const adminId = localStorage.getItem('admin_id');
        if (!adminId) return null;
        const { data, error } = await sup.from('admins').select('profile_pic').eq('id', adminId).maybeSingle();
        if (error) { console.warn('loadAdminPic supabase query error', error); return null; }
        if (data && data.profile_pic) {
          try {
            const sess = lmsAuth.currentUser && lmsAuth.currentUser();
            const key = sess && (sess.username || sess.email) ? `lms_user_photo_${String((sess.username||sess.email)).toLowerCase()}` : `lms_admin_photo_${adminId}`;
            try { localStorage.setItem(key, data.profile_pic); } catch(e){}
            try { const storedRaw = localStorage.getItem(STORAGE_USER); const stored = storedRaw ? JSON.parse(storedRaw) : {}; stored.photo = data.profile_pic; localStorage.setItem(STORAGE_USER, JSON.stringify(stored)); } catch(e){}
          } catch (e) {}
          try { if (window.showToast) window.showToast('Profile image loaded', 'success'); } catch(e){}
          return data.profile_pic;
        }
      } catch (e) { console.warn('loadAdminPic failed', e); }
      return null;
    },
    // Global helper invoked by inline onchange handlers for admin file inputs
    // Example HTML: <img id="admin-profile-img" src="default-admin.jpg"><input type="file" id="uploadPic" onchange="uploadAdminPic(this.files[0])">
    // This wrapper calls lmsApp.uploadProfilePic, updates local/session storage and the visible img elements.
    uploadAdminPic: async function(file) {
      if (!file) return null;
      try {
        const url = await this.uploadProfilePic(file);
        if (!url) return null;
        // update admin-specific img if present
        try {
          const adminImg = document.getElementById('admin-profile-img');
          if (adminImg) adminImg.src = url;
        } catch (e) {}
        // update generic avatar image in header
        try {
          const avatar = document.getElementById('avatarImg');
          const avatarInitials = document.getElementById('avatarInitials');
          if (avatarInitials) avatarInitials.remove();
          if (avatar) {
            avatar.src = url;
          } else {
            const btn = document.getElementById('profileBtn');
            if (btn) {
              const img = document.createElement('img'); img.id = 'avatarImg'; img.className = 'avatar-img'; img.src = url; btn.insertBefore(img, btn.firstChild);
            }
          }
        } catch (e) {}
        // update stored session user photo (already done in uploadProfilePic, but ensure consistency)
        try { const raw = localStorage.getItem(STORAGE_USER); const s = raw ? JSON.parse(raw) : {}; s.photo = url; localStorage.setItem(STORAGE_USER, JSON.stringify(s)); } catch(e){}
        try { if (window.showToast) window.showToast('Admin profile updated', 'success'); } catch(e){}
        return url;
      } catch (err) {
        console.error('uploadAdminPic failed', err);
        try { if (window.showToast) window.showToast('Failed to upload admin pic', 'error'); } catch(e){}
        return null;
      }
    },
    // Alias for students if inline handler uses uploadStudentPic
    uploadStudentPic: async function(file) {
      return this.uploadAdminPic(file);
    },
    // Open in-page tutoring modal for a course
    openCourseModal(courseId) {
      console.log('[lmsApp] openCourseModal called for', courseId);
      // ensure enrollment exists
      this.enroll(courseId);
      const courses = this.getCourses() || [];
      const course = courses.find(c => c.id === courseId);
      if (!course) return;

      // get user progress
      const user = lmsAuth.currentUser();
      const results = JSON.parse(localStorage.getItem(STORAGE_RESULTS) || '{}');
      const userRes = results[user.username] && results[user.username][courseId] ? results[user.username][courseId] : { completedLessons: 0 };
      const completed = userRes.completedLessons || 0;
      const total = course && course.lessons ? (Array.isArray(course.lessons) ? course.lessons.length : course.lessons) : 8;

      // build modal
      this.closeCourseModal();
      const overlay = document.createElement('div');
      overlay.id = 'courseModalOverlay';
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;';
      const modal = document.createElement('div');
      modal.id = 'courseModal';
      modal.style.cssText = 'max-width:800px;width:100%;background:#fff;border-radius:8px;padding:18px;box-shadow:0 10px 40px rgba(0,0,0,0.2);max-height:90vh;overflow:auto;';

      modal.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;">${course.title}</h3>
          <div>
            <button id="closeCourseModalBtn" style="background:#f3f4f6;border:none;padding:8px 10px;border-radius:6px;cursor:pointer;">Close</button>
          </div>
        </div>
        <p style="color:#4b5563;margin-top:0;">${course.desc}</p>
        <div style="margin:12px 0;padding:12px;background:#f9fafb;border-radius:6px;">
          <strong>Progress:</strong> <span id="courseModalProgress">${completed}/${total} lessons</span>
        </div>
        <div id="courseLessonsList" style="display:grid;gap:8px;">`;

      for (let i = 1; i <= total; i++) {
        const done = i <= completed;
        modal.innerHTML += `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:10px;border-radius:6px;background:#fff;border:1px solid #eef2f7;">
            <div style="display:flex;align-items:center;gap:12px;">
              <input type="checkbox" data-lesson="${i}" ${done ? 'checked' : ''} />
              <div>
                <div style="font-weight:600;">Lesson ${i}</div>
                <div style="font-size:0.85rem;color:#6b7280;">Short description for lesson ${i}</div>
              </div>
            </div>
            <div>
              <button data-lesson-action="${i}" style="padding:6px 10px;border-radius:6px;border:none;background:${done ? '#dc2626' : '#e5e7eb'};color:${done ? '#fff' : '#111827'};cursor:pointer;">${done ? 'Mark Incomplete' : 'Mark Complete'}</button>
            </div>
          </div>`;
      }

      modal.innerHTML += `</div>
        <div style="display:flex;gap:8px;margin-top:12px;justify-content:flex-end;">
          <button id="closeModalFooter" style="padding:8px 12px;border-radius:6px;background:#f3f4f6;border:none;">Close</button>
          <button id="takeTestBtn" style="padding:8px 12px;border-radius:6px;background:#2563eb;border:none;color:#fff;">Take Test</button>
        </div>`;

      overlay.appendChild(modal);
      document.body.appendChild(overlay);

      // wire controls
      document.getElementById('closeCourseModalBtn').addEventListener('click', () => this.closeCourseModal());
      document.getElementById('closeModalFooter').addEventListener('click', () => this.closeCourseModal());

      // lesson toggles
      modal.querySelectorAll('[data-lesson-action]').forEach(btn => {
        btn.addEventListener('click', (ev) => {
          const lesson = parseInt(btn.getAttribute('data-lesson-action'), 10);
          this.toggleLessonComplete(courseId, lesson);
          // refresh modal
          this.openCourseModal(courseId);
        });
      });

      // checkbox handlers (also toggle)
      modal.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        cb.addEventListener('change', (ev) => {
          const lesson = parseInt(cb.getAttribute('data-lesson'), 10);
          this.toggleLessonComplete(courseId, lesson);
          this.openCourseModal(courseId);
        });
      });

      const takeTestBtn = document.getElementById('takeTestBtn');
      if (takeTestBtn) {
        // only allow if all lessons complete
        if ((userRes.completedLessons || 0) < total) {
          takeTestBtn.disabled = true;
          takeTestBtn.style.opacity = '0.5';
          takeTestBtn.title = 'Finish all lessons to take the test.';
        } else {
          takeTestBtn.addEventListener('click', () => {
            // mark ready for test and navigate to exam page with selected course
            sessionStorage.setItem('lms_exam_course', courseId);
            this.closeCourseModal();
            window.location.href = 'exam.html';
          });
        }
      }
    },

    closeCourseModal() {
      const existing = document.getElementById('courseModalOverlay');
      if (existing) existing.remove();
    },

    toggleLessonComplete(courseId, lessonIndex) {
      const user = lmsAuth.currentUser();
      if (!user) { window.location.href = 'login.html'; return; }
      const results = JSON.parse(localStorage.getItem(STORAGE_RESULTS) || '{}');
      results[user.username] = results[user.username] || {};
      const courseRes = results[user.username][courseId] = results[user.username][courseId] || { enrolledAt: Date.now(), score: null, completedLessons: 0 };
      const courses = this.getCourses() || [];
      const course = courses.find(c => c.id === courseId);
      // Calculate total lessons: if lessons is an array, use length; otherwise use the number value or default to 8
      const total = course && course.lessons ? (Array.isArray(course.lessons) ? course.lessons.length : course.lessons) : 8;

      // toggle lesson: if lessonIndex <= completedLessons, mark it incomplete by decrementing; otherwise increment
      if ((courseRes.completedLessons || 0) >= lessonIndex) {
        // mark incomplete: set completedLessons to lessonIndex-1
        courseRes.completedLessons = lessonIndex - 1;
      } else {
        courseRes.completedLessons = lessonIndex;
      }

      // if completed all lessons, set score to 100 so completion is tracked
      if (courseRes.completedLessons >= total) {
        courseRes.score = 100;
      }
      localStorage.setItem(STORAGE_RESULTS, JSON.stringify(results));
      // re-render dashboard trackers
      try { this.renderDashboard(); } catch (e) {}
      // notify other open pages that progress changed
      try { window.dispatchEvent(new Event('lms:progress-updated')); } catch (e) {}
    },
    adminLogin(email, ascCode) {
      // Require email + ASC code; no signup allowed for admins.
      const show = (msg, type='error') => { try { if (window.showToast) return window.showToast(msg, type); } catch(e){}; try { alert(msg); } catch(e){} };
      if (!email || !ascCode) { show('Please enter email and ASC Code'); return; }
      const admins = JSON.parse(localStorage.getItem('lms_admins') || '[]');
      const found = admins.find(a => (a.email || '').toLowerCase() === (email||'').toLowerCase());
      if (!found) { show('Admin not found', 'error'); return; }
      // compare ASC code against possible fields
      const provided = (ascCode || '').toString().toUpperCase();
      const keys = ['asc_code','staffCode','staffcode','admincode','code'];
      let ok = false;
      for (let k of keys) {
        try { if (found[k] && found[k].toString().toUpperCase() === provided) { ok = true; break; } } catch (e) {}
      }
      if (!ok) { show('Invalid ASC Code', 'error'); return; }
      const user = {
        username: (found.email || '').toLowerCase(),
        email: (found.email || '').toLowerCase(),
        staffCode: provided,
        role: 'admin',
        firstname: found.firstname || '',
        surname: found.surname || '',
        name: found.name || ((found.firstname || '') + ' ' + (found.surname || '')).trim(),
        loggedAt: Date.now()
      };
      // attach any previously saved avatar for this admin (localStorage photo keys)
      try {
        const candKeys = [];
        const uname = (found.email || '').toLowerCase();
        if (uname) candKeys.push(`lms_user_photo_${uname}`);
        if (found.email) candKeys.push(`lms_user_photo_${found.email}`);
        if (found.email) candKeys.push(`lms_user_photo_${String(found.email).toLowerCase()}`);
        for (let k of candKeys) {
          try {
            const v = localStorage.getItem(k);
            if (v) { user.photo = v; break; }
          } catch (e) { }
        }
      } catch (e) {}
      localStorage.setItem(STORAGE_USER, JSON.stringify(user));
      window.location.href = 'admindashboard.html';
    },
    logout() {
      // determine redirect first, then clear session
      const user = this.currentUser();
      const redirectUrl = user && user.role === 'admin' ? 'adminlogin.html' : 'login.html';
      try { localStorage.removeItem(STORAGE_USER); } catch (e) {}
      window.location.href = redirectUrl;
    },
    currentUser() {
      const raw = localStorage.getItem(STORAGE_USER);
      return raw ? JSON.parse(raw) : null;
    },
    requireAuth() {
      const u = this.currentUser();
      if (!u) {
        window.location.href = 'login.html';
      }
      return u;
    }
  };

  // App rendering and actions
  const lmsApp = {
    getCourses() {
      return JSON.parse(localStorage.getItem(STORAGE_COURSES) || '[]');
    },
    saveCourses(list) {
      localStorage.setItem(STORAGE_COURSES, JSON.stringify(list));
    },
    getCoursesByAdmin(email) {
      const normalized = (email || '').toLowerCase();
      return this.getCourses().filter(c => (c.ownerEmail || '').toLowerCase() === normalized);
    },
    // Course materials helpers
    getCourseMaterials(courseId) {
      if (!courseId) return [];
      const courses = this.getCourses() || [];
      const course = courses.find(c => c.id === courseId);
      return (course && course.materials) ? course.materials : [];
    },
    // Return courses for a given user with progress merged in
    getUserCourses(username) {
      if (!username) return [];
      const all = this.getCourses() || [];
      const results = JSON.parse(localStorage.getItem(STORAGE_RESULTS) || '{}');
      const userRes = (results[username]) || {};
      // return courses where user has an entry (enrolled or progress), otherwise include enrolled if present
      return all.map(c => {
        const cr = userRes[c.id] || {};
        return Object.assign({}, c, { progress: { completedLessons: cr.completedLessons || 0, totalLessons: (c.lessons && c.lessons.length) ? c.lessons.length : (c.totalLessons || c.lessons || 0), score: cr.score === undefined ? null : cr.score, enrolledAt: cr.enrolledAt || null } });
      }).filter(c => c.progress.enrolledAt || c.progress.completedLessons > 0 || c.progress.score !== null && c.progress.score !== undefined);
    },
    addCourseMaterial(courseId, material) {
      if (!courseId || !material) return null;
      const courses = this.getCourses() || [];
      const idx = courses.findIndex(c => c.id === courseId);
      if (idx === -1) return null;
      // Ownership enforcement: only course owner admin can add materials
      try {
        const current = lmsAuth && lmsAuth.currentUser && lmsAuth.currentUser();
        const owner = (courses[idx].ownerEmail || '').toLowerCase();
        if (!current || current.role !== 'admin' || (current.email || '').toLowerCase() !== owner) {
          return null;
        }
      } catch (e) { return null; }
      const m = Object.assign({}, material);
      m.id = m.id || 'mat' + Date.now();
      m.type = m.type || 'image';
      m.title = m.title || '';
      m.description = m.description || '';
      m.data = m.data || null; // base64 or url
      m.steps = m.steps || [];
      m.createdAt = Date.now();
      courses[idx].materials = courses[idx].materials || [];
      courses[idx].materials.push(m);
      this.saveCourses(courses);
      return m;
    },
    updateCourseMaterial(courseId, materialId, updates) {
      if (!courseId || !materialId || !updates) return null;
      const courses = this.getCourses() || [];
      const cidx = courses.findIndex(c => c.id === courseId);
      if (cidx === -1) return null;
      // Ownership enforcement: only course owner admin can update materials
      try {
        const current = lmsAuth && lmsAuth.currentUser && lmsAuth.currentUser();
        const owner = (courses[cidx].ownerEmail || '').toLowerCase();
        if (!current || current.role !== 'admin' || (current.email || '').toLowerCase() !== owner) {
          return null;
        }
      } catch (e) { return null; }
      const mats = courses[cidx].materials || [];
      const midx = mats.findIndex(m => m.id === materialId);
      if (midx === -1) return null;
      mats[midx] = Object.assign({}, mats[midx], updates);
      courses[cidx].materials = mats;
      this.saveCourses(courses);
      return mats[midx];
    },
    removeCourseMaterial(courseId, materialId) {
      if (!courseId || !materialId) return false;
      const courses = this.getCourses() || [];
      const cidx = courses.findIndex(c => c.id === courseId);
      if (cidx === -1) return false;
      // Ownership enforcement: only course owner admin can remove materials
      try {
        const current = lmsAuth && lmsAuth.currentUser && lmsAuth.currentUser();
        const owner = (courses[cidx].ownerEmail || '').toLowerCase();
        if (!current || current.role !== 'admin' || (current.email || '').toLowerCase() !== owner) {
          return false;
        }
      } catch (e) { return false; }
      const mats = courses[cidx].materials || [];
      const midx = mats.findIndex(m => m.id === materialId);
      if (midx === -1) return false;
      mats.splice(midx, 1);
      courses[cidx].materials = mats;
      this.saveCourses(courses);
      return true;
    },
    deleteCourseByAdmin(courseId, email) {
      if (!courseId) return false;
      const normalized = (email || '').toLowerCase();
      const courses = this.getCourses() || [];
      const idx = courses.findIndex(c => c.id === courseId && (c.ownerEmail || '').toLowerCase() === normalized);
      if (idx === -1) return false;
      // optimistic local remove
      courses.splice(idx, 1);
      this.saveCourses(courses);

      // background delete in Supabase
      (async () => {
        try {
          const _sc = window.SupabaseClient || window.supabaseClient;
          if (_sc && _sc.deleteCourse) {
            await _sc.deleteCourse(courseId);
          }
        } catch (e) { console.warn('background deleteCourse sync failed', e); }
      })();

      return true;
    },
    // Update course: only allow update if admin/email matches ownerEmail
    updateCourse(courseId, updates, adminEmail) {
      if (!courseId || !updates) return null;
      const courses = this.getCourses() || [];
      const idx = courses.findIndex(c => c.id === courseId);
      if (idx === -1) return null;
      const existing = courses[idx];
      const owner = (existing.ownerEmail || '').toLowerCase();
      if (adminEmail && owner !== (adminEmail || '').toLowerCase()) return null;
      // merge allowed fields (include database fields like course_code, course_title, unit, level)
      const allowed = ['title','desc','lessons','ownerEmail','course_code','course_title','unit','level'];
      const merged = Object.assign({}, existing);
      Object.keys(updates).forEach(k => { if (allowed.indexOf(k) !== -1) merged[k] = updates[k]; });
      // optimistic local update
      courses[idx] = merged;
      this.saveCourses(courses);

      // background update to Supabase
      (async () => {
        try {
          const _sc = window.SupabaseClient || window.supabaseClient;
          if (_sc && _sc.updateCourse) {
            const remote = await _sc.updateCourse(courseId, updates);
            if (remote && remote.id) {
              try {
                const all = JSON.parse(localStorage.getItem('lms_courses') || '[]');
                const i = all.findIndex(x => x.id === courseId);
                if (i > -1) { all[i]._synced = true; localStorage.setItem('lms_courses', JSON.stringify(all)); }
              } catch (e) { console.warn('mark local course synced failed', e); }
            }
          }
        } catch (e) { console.warn('background updateCourse sync failed', e); }
      })();

      return merged;
    },
    // Add a new course (admin created). Sets ownerEmail if provided.
    addCourse(course) {
      if (!course) return null;
      const list = this.getCourses() || [];
      const c = Object.assign({}, course);
      c.id = c.id || 'c' + Date.now();
      c.ownerEmail = (c.ownerEmail || '').toLowerCase();
      c.createdAt = c.createdAt || Date.now();
      // support DB-friendly fields for backend: course_code, course_title, unit, level, created_by, created_at
      c.course_code = c.course_code || (c.code || c.id);
      c.course_title = c.course_title || c.title || '';
      c.unit = c.unit || (c.units || null);
      c.level = c.level || null;
      c.created_by = c.created_by || c.ownerEmail || null;
      c.created_at = c.created_at || c.createdAt;
      // optimistic local add
      list.push(c);
      this.saveCourses(list);

      // background sync to Supabase if available
      (async () => {
        try {
          const _sc = window.SupabaseClient || window.supabaseClient;
          if (_sc && _sc.addCourse) {
            // prepare remote payload matching backend schema
            const remotePayload = {
              id: c.id,
              course_code: c.course_code,
              course_title: c.course_title,
              unit: c.unit,
              level: c.level,
              created_by: c.created_by,
              created_at: c.created_at,
              // keep descriptive fields too for app compatibility
              desc: c.desc || '',
              lessons: c.lessons || 0,
              ownerEmail: c.ownerEmail || ''
            };
            const remote = await _sc.addCourse(remotePayload);
            if (remote && remote.id) {
              // mark local record as synced and update id if changed
              try {
                const all = JSON.parse(localStorage.getItem('lms_courses') || '[]');
                const idx = all.findIndex(x => x.id === c.id);
                if (idx > -1) {
                  all[idx]._synced = true;
                  if (remote.id && remote.id !== all[idx].id) all[idx].remoteId = remote.id;
                  localStorage.setItem('lms_courses', JSON.stringify(all));
                }
              } catch (e) { console.warn('update local course after sync failed', e); }
            }
          }
        } catch (e) { console.warn('background addCourse sync failed', e); }
      })();

      return c;
    },
    // Non-destructive demo seeding for a user's progress so dashboard shows trackers
    seedSampleProgress(username) {
      if (!username) return;
      const results = JSON.parse(localStorage.getItem(STORAGE_RESULTS) || '{}');
      if (!results[username] || Object.keys(results[username]).length === 0) {
        const courses = this.getCourses() || [];
        if (courses.length > 0) {
          results[username] = results[username] || {};
          // Enroll in first course and mark completed (set completedLessons to full count)
          results[username][courses[0].id] = { enrolledAt: Date.now() - 14 * 24 * 3600 * 1000, score: 85, completedLessons: courses[0].lessons || 0 };
          // Enroll in second course and mark partly completed
          if (courses[1]) {
            results[username][courses[1].id] = { enrolledAt: Date.now() - 3 * 24 * 3600 * 1000, score: null, completedLessons: Math.max(1, Math.floor((courses[1].lessons || 4) / 4)) };
          }
          localStorage.setItem(STORAGE_RESULTS, JSON.stringify(results));
        }
      }
    },
    renderDashboard() {
      seedCourses();
      // Do NOT auto-seed demo progress for real users — that caused dashboards
      // to show fake progress for users who haven't attempted courses.
      // If you need to seed demo data for testing, append `?seedDemo=1` to the URL.
      try {
        const cu = lmsAuth.currentUser && lmsAuth.currentUser();
        const params = new URLSearchParams(window.location.search);
        if (cu && cu.username && params.get('seedDemo') === '1') {
          this.seedSampleProgress(cu.username);
        }
      } catch (e) {}
      const container = document.getElementById('coursesList');
      if (!container) return;
      const courses = this.getCourses();
      container.innerHTML = '';
      // restore previously selected course
      const selectedId = sessionStorage.getItem('lms_selected_course');
      courses.forEach(c => {
        const card = document.createElement('div');
        card.className = 'course-card';
        card.setAttribute('data-course-id', c.id);
        // compute per-user progress for this course (if available)
        const currentUser = lmsAuth.currentUser && lmsAuth.currentUser();
        const prog = (window.lmsProgress && currentUser) ? window.lmsProgress.getCourseProgress(currentUser.username, c.id) : { isEnrolled: false, isCompleted: false, score: 0, status: 'Not Started' };
          const results = JSON.parse(localStorage.getItem(STORAGE_RESULTS) || '{}');
          const userResults = (currentUser && results[currentUser.username]) || {};
          const userCourseRes = userResults[c.id] || {};
          const completedLessons = userCourseRes.completedLessons || 0;
          const totalLessons = (c.lessons && c.lessons.length) ? c.lessons.length : (c.totalLessons || 8);
          const percent = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : (prog.isCompleted ? prog.score : (prog.isEnrolled ? 50 : 0));
        // calculate small gauge coordinates
        const angle = (percent / 100) * 270 - 135;
        const rad = (angle * Math.PI) / 180;
        const gx = 32 + 20 * Math.cos(rad);
        const gy = 32 + 20 * Math.sin(rad);
        const largeArc = percent > 50 ? 1 : 0;

        card.innerHTML = `
          <div style="display:flex;align-items:center;gap:12px;">
            <svg width="64" height="64" style="flex:0 0 64px;">
              <circle cx="32" cy="32" r="24" fill="none" stroke="#e5e7eb" stroke-width="6" />
              <path d="M 32 8 A 24 24 0 ${largeArc} 1 ${gx} ${gy}" fill="none" stroke="${prog.isCompleted ? '#16a34a' : (prog.isEnrolled ? '#f59e0b' : '#9ca3af')}" stroke-width="5" stroke-linecap="round" />
              <circle cx="32" cy="32" r="3" fill="${prog.isCompleted ? '#16a34a' : (prog.isEnrolled ? '#f59e0b' : '#9ca3af')}" />
              <text x="32" y="36" text-anchor="middle" font-size="12" fill="#111827">${percent}%</text>
            </svg>
            <div style="flex:1;">
              <h3 style="margin:0;font-size:1rem;">📘 ${c.title}</h3>
                <h3 style="display:flex;align-items:center;gap:8px;">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <path d="M3 5.5C3 4.67 3.67 4 4.5 4H19.5C20.33 4 21 4.67 21 5.5V18.5C21 19.33 20.33 20 19.5 20H4.5C3.67 20 3 19.33 3 18.5V5.5Z" stroke="#111827" stroke-width="1.2" stroke-linejoin="round"/>
                    <path d="M7 8H17" stroke="#111827" stroke-width="1.2" stroke-linecap="round"/>
                  </svg>
                  <span>${c.title}</span>
                </h3>
              <p style="margin:6px 0 0;color:#4b5563;font-size:0.9rem;">${c.desc}</p>
                <p style="margin:6px 0 0;color:#6b7280;font-size:0.85rem;">${completedLessons}/${totalLessons} lessons</p>
            </div>
            <div class="course-actions" style="display:flex;flex-direction:column;gap:8px;align-items:flex-end;">
              <button class="enroll-course-btn" data-course-id="${c.id}" style="background:none;border:none;color:#0ea5e9;text-decoration:underline;font-weight:600;padding:6px 0;cursor:pointer;">Enroll</button>
            </div>
          </div>
        `;
        if (selectedId === c.id) card.classList.add('selected');
        // click to select this course for sidebar actions
        card.addEventListener('click', function (ev) {
          // ignore clicks on action buttons
          if (ev.target.closest('.course-actions')) return;
          // clear existing selected
          document.querySelectorAll('.course-card.selected').forEach(n => n.classList.remove('selected'));
          card.classList.add('selected');
          sessionStorage.setItem('lms_selected_course', c.id);
        });
        container.appendChild(card);

        // No inline Enter Course button binding — students use the Start Course link to open viewer
      });
      
      // Add event delegation for Enroll buttons
      container.addEventListener('click', (e) => {
        const enrollBtn = e.target.closest('.enroll-course-btn');
        if (enrollBtn) {
          const courseId = enrollBtn.getAttribute('data-course-id');
          const course = this.getCourses().find(c => c.id === courseId);
          if (courseId && course) {
            // Show confirmation popup
            this.showEnrollmentConfirmation(course);
          }
        }
      });
      
      // mark My Courses link active
      const myLink = document.getElementById('linkMyCourses');
      if (myLink) { myLink.classList.add('active'); }
      // wire Start Exam link in sidebar - direct navigation without course selection
      const startExamLink = document.getElementById('linkStartExam');
      if (startExamLink) {
        startExamLink.addEventListener('click', function (e) {
          e.preventDefault();
          window.location.href = 'exam.html';
        });
      }
    },
    initHeader() {
      const user = lmsAuth.currentUser();
      const section = document.getElementById('profileSection');
      if (!section) return;
      // Build full name from firstname + surname, fallback to username or 'Guest'
      const firstname = user && user.firstname ? user.firstname : '';
      const surname = user && user.surname ? user.surname : '';
      // show surname then firstname when available (as requested)
      const name = (firstname && surname && firstname.trim() !== surname.trim())
        ? `${surname} ${firstname}`
        : (firstname || surname) ? (firstname || surname) : (user && user.username) || 'Guest';
      const initials = String(name).split(' ').map(s => s && s[0]).filter(Boolean).slice(0,2).join('').toUpperCase();

      // try to load stored photo for this user (keyed by username or email)
      // Accept multiple fallback keys to handle legacy or inconsistent username formats.
      const photoCandidates = [];
      if (user && user.username) photoCandidates.push(`lms_user_photo_${user.username}`);
      if (user && user.username) photoCandidates.push(`lms_user_photo_${String(user.username).toLowerCase()}`);
      if (user && user.email) photoCandidates.push(`lms_user_photo_${String(user.email).toLowerCase()}`);
      // also allow photo stored directly on the user object (preferred)
      let photoData = (user && user.photo) ? user.photo : null;
      let photoKey = null;
      if (!photoData) {
        for (let k of photoCandidates) {
          try {
            const v = localStorage.getItem(k);
            if (v) { photoData = v; photoKey = k; break; }
          } catch (e) { /* ignore storage read errors */ }
        }
      }

      const greet = firstname && surname ? `${firstname} ${surname}` : (firstname ? `${firstname}` : 'Guest');
      section.innerHTML = `
        <div class="profile-inner">
          <button id="profileBtn" class="profile-button" aria-haspopup="true" aria-expanded="false">
            ${photoData ? `<img id="avatarImg" class="avatar-img" src="${photoData}" alt="avatar">` : `<span id="avatarInitials" class="avatar-initials">${initials}</span>`}
          </button>
          <div class="profile-name-below">
                      <div class="profile-name-side">
            <div class="profile-greeting">Welcome, ${greet}</div>
          </div>
          <input id="profileFile" type="file" accept="image/*">
          <div id="profileDropdown" class="profile-dropdown" role="menu">
            <div class="profile-info">
              <strong>${name}</strong>
            </div>
            <a href="profile.html">Profile</a>
            <a href="login.html" id="profileLogout" data-action="logout">Logout</a>
          </div>
        </div>
      `;

      const profileBtn = document.getElementById('profileBtn');
      const profileFile = document.getElementById('profileFile');
      const profileSection = section;
      const avatarImg = document.getElementById('avatarImg');
      const avatarInitials = document.getElementById('avatarInitials');

      function closeDropdown() {
        profileSection.classList.remove('open');
        profileBtn.setAttribute('aria-expanded','false');
      }

      // clicking avatar opens file picker to change photo
      profileBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        // if file input exists, open it for editing photo; short click toggles dropdown as well
        if (profileFile) {
          profileFile.click();
        }
      });

      // Handle chosen file
      if (profileFile) {
        profileFile.addEventListener('change', async function (ev) {
          const f = ev.target.files && ev.target.files[0];
          if (!f) return;
          try {
            const url = await lmsApp.uploadProfilePic(f);
            // update UI with returned URL or dataUrl
            if (avatarInitials) avatarInitials.remove();
            if (avatarImg) {
              avatarImg.src = url;
            } else {
              const img = document.createElement('img');
              img.id = 'avatarImg';
              img.className = 'avatar-img';
              img.src = url;
              const btn = document.getElementById('profileBtn');
              btn.insertBefore(img, btn.firstChild);
            }
          } catch (err) { console.error('Failed to upload avatar', err); }
        });
      }

      // If no local photoData was found, try loading from Supabase (remote) and update UI
      try {
        if (!photoData && (window.supabase || window.SupabaseClient) && lmsApp) {
          if (user && user.role === 'admin' && lmsApp.loadAdminPic) {
            lmsApp.loadAdminPic().then(function(url){
              if (!url) return;
              try { if (avatarInitials) avatarInitials.remove(); } catch(e){}
              if (avatarImg) { avatarImg.src = url; } else {
                const img = document.createElement('img'); img.id = 'avatarImg'; img.className = 'avatar-img'; img.src = url; const btn = document.getElementById('profileBtn'); if (btn) btn.insertBefore(img, btn.firstChild);
              }
            }).catch(e=>{console.warn('loadAdminPic error', e);});
          } else if (lmsApp.loadProfilePic) {
            lmsApp.loadProfilePic().then(function(url){
              if (!url) return;
              try { if (avatarInitials) avatarInitials.remove(); } catch(e){}
              if (avatarImg) { avatarImg.src = url; } else {
                const img = document.createElement('img'); img.id = 'avatarImg'; img.className = 'avatar-img'; img.src = url; const btn = document.getElementById('profileBtn'); if (btn) btn.insertBefore(img, btn.firstChild);
              }
            }).catch(e=>{console.warn('loadProfilePic error', e);});
          }
        }
      } catch(e) {}

      // toggle dropdown by right-clicking (or long-press) on profile area — also provide toggle on small secondary click
      profileSection.addEventListener('contextmenu', function (ev) { ev.preventDefault(); profileSection.classList.toggle('open'); });

      // close when clicking outside
      document.addEventListener('click', function (ev) {
        if (!profileSection.contains(ev.target)) {
          closeDropdown();
        }
      });

      // Global header menu toggle (hamburger) - ensure responsive behavior
      try {
        const menuToggleBtn = document.getElementById('menuToggle');
        const headerMenuRoot = document.getElementById('headerMenu');
        if (menuToggleBtn && headerMenuRoot) {
          // accessible label
          if (!menuToggleBtn.getAttribute('aria-label')) menuToggleBtn.setAttribute('aria-label', 'Menu');
          menuToggleBtn.addEventListener('click', function (ev) {
            ev.stopPropagation();
            headerMenuRoot.classList.toggle('open');
            menuToggleBtn.setAttribute('aria-expanded', headerMenuRoot.classList.contains('open') ? 'true' : 'false');
          });
          // keyboard support
          menuToggleBtn.addEventListener('keydown', function (ev) {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              menuToggleBtn.click();
            }
          });
          // close when clicking outside header area
          document.addEventListener('click', function (ev) {
            if (!headerMenuRoot.contains(ev.target) && headerMenuRoot.classList.contains('open')) {
              headerMenuRoot.classList.remove('open');
              menuToggleBtn.setAttribute('aria-expanded', 'false');
            }
          });
        }
      } catch (e) { }

      // logout link
      const logoutLink = document.getElementById('profileLogout');
      if (logoutLink) {
        logoutLink.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          if (lmsAuth && lmsAuth.logout) {
            lmsAuth.logout();
          }
        });
      }
    },
    enroll(courseId) {
      const user = lmsAuth.currentUser();
      if (!user) { window.location.href = 'login.html'; return; }
      // mark enrollment in results object
      const results = JSON.parse(localStorage.getItem(STORAGE_RESULTS) || '{}');
      if (!results[user.username]) results[user.username] = {};
      const wasEnrolled = results[user.username][courseId] && results[user.username][courseId].enrolledAt;
      results[user.username][courseId] = results[user.username][courseId] || { enrolledAt: Date.now(), score: null, completedLessons: 0 };
      localStorage.setItem(STORAGE_RESULTS, JSON.stringify(results));
      // Dispatch enrollment event to update tracker in real-time
      if (!wasEnrolled) {
        console.log('[ENROLL] Dispatching lms:enrollment-updated event', { courseId, username: user.username });
        const event = new CustomEvent('lms:enrollment-updated', { detail: { courseId: courseId, username: user.username } });
        window.dispatchEvent(event);
      } else {
        console.log('[ENROLL] Already enrolled in course', courseId);
      }
      // enrollment persisted; don't redirect here (dashboard opens modal)
    },
    showEnrollmentConfirmation(course) {
      // Remove existing overlay if any
      const existing = document.getElementById('enrollmentConfirmOverlay');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.id = 'enrollmentConfirmOverlay';
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:10000;padding:20px;';

      const modal = document.createElement('div');
      modal.style.cssText = 'background:#fff;padding:24px;border-radius:8px;max-width:500px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,0.3);text-align:center;';

      modal.innerHTML = `
        <h3 style="margin:0 0 12px;color:#1f2937;font-size:1.25rem;">Confirm Enrollment</h3>
        <p style="margin:0 0 16px;color:#666;font-size:0.95rem;">Are you sure you want to enroll in <strong>${course.title}</strong>?</p>
        <p style="margin:0 0 20px;color:#999;font-size:0.85rem;">You will have access to all course materials and assessments.</p>
        <div style="display:flex;gap:12px;justify-content:center;">
          <button id="confirmEnrollBtn" style="background:#16a34a;color:#fff;border:none;padding:10px 24px;border-radius:6px;cursor:pointer;font-weight:600;font-size:0.95rem;">Confirm Enrollment</button>
          <button id="cancelEnrollBtn" style="background:#f3f4f6;color:#111827;border:none;padding:10px 24px;border-radius:6px;cursor:pointer;font-weight:600;font-size:0.95rem;">Cancel</button>
        </div>
      `;

      overlay.appendChild(modal);
      document.body.appendChild(overlay);

      // Cancel button
      document.getElementById('cancelEnrollBtn').addEventListener('click', () => {
        overlay.remove();
      });

      // Confirm button
      document.getElementById('confirmEnrollBtn').addEventListener('click', () => {
        // Enroll the student
        this.enroll(course.id);
        overlay.remove();
        // Navigate to course viewer page after a short delay to allow event processing
        setTimeout(() => {
          window.location.href = `courseviewerpage.html?id=${course.id}`;
        }, 100);
      });
    },
    renderCourseDetail() {
      seedCourses();
      const params = new URLSearchParams(window.location.search);
      const id = params.get('id');
      const container = document.getElementById('courseDetail');
      if (!container) return;
      const course = this.getCourses().find(c => c.id === id);
      if (!course) {
        container.innerHTML = '<p>Course not found.</p>';
        return;
      }
      container.innerHTML = `
        <h2>${course.title}</h2>
        <p>${course.desc}</p>
        <p>Lessons: ${course.lessons}</p>
        <div class="course-actions">
          <button class="btn" onclick="window.lmsApp.startExam('${course.id}')">Start Exam</button>
          <a class="btn" href="dashboard.html">Back</a>
        </div>
      `;
    },
    startExam(courseId) {
      // For now, store selected course id in session and go to exam page
      sessionStorage.setItem('lms_exam_course', courseId);
      window.location.href = 'exam.html';
    },
    renderExam() {
      const courseId = sessionStorage.getItem('lms_exam_course');
      const area = document.getElementById('examArea');
      if (!area) return;
      if (!courseId) { area.innerHTML = '<p>No exam selected.</p>'; return; }

      // simple sample questions per course (static)
      const sampleQuestions = {
        c1: [
          { id: 'q1', q: 'What keyword declares a variable in modern JS?', options: ['var','let','fun'], a: 1 },
          { id: 'q2', q: 'Which method selects an element by id?', options: ['getElementById','querySelectorAll','byId'], a: 0 }
        ],
        c2: [
          { id: 'q1', q: 'HTML stands for?', options: ['HyperText Markup Language','Home Tool Markup Language'], a: 0 }
        ],
        c3: [
          { id: 'q1', q: 'A FIFO data structure is called?', options: ['Stack','Queue'], a: 1 }
        ]
      };

      const questions = sampleQuestions[courseId] || [];
      if (!questions.length) { area.innerHTML = '<p>No exam available for this course.</p>'; return; }

      area.innerHTML = '<h2>Exam</h2>';
      const form = document.createElement('form');
      questions.forEach((qq, idx) => {
        const qdiv = document.createElement('div');
        qdiv.className = 'question';
        let html = `<p><strong>${idx + 1}. ${qq.q}</strong></p>`;
        qq.options.forEach((opt, oi) => {
          html += `<label><input type="radio" name="${qq.id}" value="${oi}"> ${opt}</label><br>`;
        });
        qdiv.innerHTML = html;
        form.appendChild(qdiv);
      });
      const submit = document.createElement('button');
      submit.className = 'btn';
      submit.type = 'button';
      submit.textContent = 'Submit Exam';
      submit.addEventListener('click', function () {
        const formData = new FormData(form);
        let score = 0;
        questions.forEach(q => {
          const ans = formData.get(q.id);
          if (ans !== null && parseInt(ans, 10) === q.a) score += 1;
        });
        const pct = Math.round((score / questions.length) * 100);
        lmsApp.saveResult(courseId, pct);
        area.innerHTML = `<h2>Result</h2><p>Your score: ${score}/${questions.length} (${pct}%)</p><p><a class="btn" href="dashboard.html">Back to Dashboard</a></p>`;
      });

      form.appendChild(submit);
      area.appendChild(form);
    },
    saveResult(courseId, pct) {
      const user = lmsAuth.currentUser();
      if (!user) { window.location.href = 'login.html'; return; }
      const results = JSON.parse(localStorage.getItem(STORAGE_RESULTS) || '{}');
      if (!results[user.username]) results[user.username] = {};
      results[user.username][courseId] = results[user.username][courseId] || {};
      results[user.username][courseId].score = pct;
      results[user.username][courseId].finishedAt = Date.now();
      localStorage.setItem(STORAGE_RESULTS, JSON.stringify(results));
      alert('Result saved');
    }
    ,
    // Admins & Materials helpers
    getAdmins() {
      return JSON.parse(localStorage.getItem('lms_admins') || '[]');
    },
    getMaterials() {
      return JSON.parse(localStorage.getItem('lms_materials') || '[]');
    },
    getMaterialsByAdmin(email) {
      const mats = this.getMaterials();
      const normalized = (email || '').toLowerCase();
      return mats.filter(m => (m.adminEmail || '').toLowerCase() === normalized);
    },
    getMaterialsByAdminAndCourse(email, courseId) {
      const normalized = (email || '').toLowerCase();
      return this.getMaterials().filter(m => (m.adminEmail || '').toLowerCase() === normalized && (!courseId || m.courseId === courseId));
    },
    // ensure there is a materials array (optional sample seed)
    seedMaterials() {
      const existing = JSON.parse(localStorage.getItem('lms_materials') || '[]');
      if (existing && existing.length) return;
      const admins = this.getAdmins();
      if (!admins || !admins.length) return;
      const sample = [];
      const courses = JSON.parse(localStorage.getItem(STORAGE_COURSES) || '[]');
      const defaultCourseId = courses && courses.length ? courses[0].id : null;
      const levels = ['100', '200', '300', '400'];
      // create sample materials per admin and level
      admins.forEach((a, idx) => {
        levels.forEach((level, lIdx) => {
          sample.push({
            id: 'm' + (idx * 10 + lIdx),
            adminEmail: a.email,
            adminName: a.name || (a.firstname + ' ' + (a.surname || '')),
            level: level,
            courseId: defaultCourseId,
            title: `${level} Level material by ${a.name || a.email}`,
            description: 'Sample PDF/document for the course',
            url: '#',
            uploadedAt: Date.now()
          });
        });
      });
      localStorage.setItem('lms_materials', JSON.stringify(sample));
    }
    ,
    getMaterialsByAdminAndLevel(email, level) {
      const normalized = (email || '').toLowerCase();
      return this.getMaterials().filter(m => (m.adminEmail || '').toLowerCase() === normalized && (!level || m.level === level));
    },
    // Assignments helpers
    getAssignments() {
      return JSON.parse(localStorage.getItem('lms_assignments') || '[]');
    },
    getAssignmentsByAdminAndCourse(email, courseId) {
      const normalized = (email || '').toLowerCase();
      return this.getAssignments().filter(a => (a.adminEmail || '').toLowerCase() === normalized && (!courseId || a.courseId === courseId));
    },
    getAssignmentsByAdminAndLevel(email, level) {
      const normalized = (email || '').toLowerCase();
      return this.getAssignments().filter(a => (a.adminEmail || '').toLowerCase() === normalized && (!level || a.level === level));
    },
    addAssignment(assignment) {
      if (!assignment) return null;
      const user = lmsAuth && lmsAuth.currentUser && lmsAuth.currentUser();
      const a = Object.assign({}, assignment);
      // normalize admin email
      a.adminEmail = (a.adminEmail || (user && user.email) || '').toLowerCase();
      a.adminName = a.adminName || (user && (user.name || (user.firstname + ' ' + (user.surname || '')))) || a.adminEmail;
      a.id = a.id || 'as' + Date.now();
      a.createdAt = Date.now();
      // optional fields: level, department, courseId, dueAt, data (base64/url)
      a.level = a.level || null;
      a.department = a.department || null;
      a.courseId = a.courseId || null;
      a.dueAt = a.dueAt || null;
      a.data = a.data || null;

      const all = this.getAssignments() || [];
      all.push(a);
      localStorage.setItem('lms_assignments', JSON.stringify(all));

      // If assignment is attached to a course, also add as course material with isAssignment flag (ownership enforced)
      if (a.courseId) {
        try {
          const courses = this.getCourses() || [];
          const idx = courses.findIndex(c => c.id === a.courseId);
          if (idx !== -1) {
            const current = lmsAuth && lmsAuth.currentUser && lmsAuth.currentUser();
            const owner = (courses[idx].ownerEmail || '').toLowerCase();
            if (current && current.role === 'admin' && (current.email || '').toLowerCase() === owner) {
              courses[idx].materials = courses[idx].materials || [];
              const mat = { id: 'mat' + Date.now() + '_' + Math.floor(Math.random()*999), title: a.title || 'Assignment', type: 'document', description: a.description || '', data: a.data || null, isAssignment: true, createdAt: Date.now() };
              courses[idx].materials.push(mat);
              this.saveCourses(courses);
            }
          }
        } catch (e) { /* ignore */ }
      }

      return a;
    },
    // Enrollment helpers
    getEnrolledStudents(courseId) {
      if (!courseId) return [];
      const results = JSON.parse(localStorage.getItem(STORAGE_RESULTS) || '{}');
      const studentsStore = JSON.parse(localStorage.getItem('lms_students') || '{}');
      const enrolled = [];
      Object.keys(results).forEach(username => {
        const userCourses = results[username] || {};
        const cr = userCourses[courseId];
        if (cr && cr.enrolledAt) {
          const stud = studentsStore[username] || { firstname: '', surname: '', matric: username, schoolemail: '' };
          const photoKey = `lms_user_photo_${username}`;
          const photo = localStorage.getItem(photoKey) || null;
          enrolled.push({
            matric: username,
            firstname: stud.firstname || '',
            surname: stud.surname || '',
            name: ((stud.firstname || '') + ' ' + (stud.surname || '')).trim() || username,
            email: stud.schoolemail || '',
            photo: photo,
            enrolledAt: cr.enrolledAt,
            completedLessons: cr.completedLessons || 0,
            score: cr.score || null
          });
        }
      });
      return enrolled;
    },
    getStudentPhoto(matric) {
      if (!matric) return null;
      return localStorage.getItem(`lms_user_photo_${matric}`) || null;
    },
    seedAssignments() {
      const existing = JSON.parse(localStorage.getItem('lms_assignments') || '[]');
      if (existing && existing.length) return;
      const admins = this.getAdmins();
      if (!admins || !admins.length) return;
      const courses = JSON.parse(localStorage.getItem(STORAGE_COURSES) || '[]');
      const defaultCourseId = courses && courses.length ? courses[0].id : null;
      const levels = ['100', '200', '300', '400'];
      const sample = [];
      admins.forEach((a, idx) => {
        levels.forEach((level, lIdx) => {
          sample.push({
            id: 'as' + (idx * 10 + lIdx),
            adminEmail: a.email,
            adminName: a.name || (a.firstname + ' ' + (a.surname || '')),
            level: level,
            courseId: defaultCourseId,
            title: `${level} Level Assignment by ${a.name || a.email}`,
            description: 'Sample assignment description',
            dueAt: Date.now() + 7 * 24 * 3600 * 1000
          });
        });
      });
      localStorage.setItem('lms_assignments', JSON.stringify(sample));
    },
    // Exams helpers
    getExams() {
      return JSON.parse(localStorage.getItem('lms_exams') || '[]');
    },
    getExamsByCourse(courseId) {
      if (!courseId) return [];
      return this.getExams().filter(e => e.courseId === courseId);
    },
    addExam(exam) {
      if (!exam) return null;
      const exams = this.getExams();
      const e = Object.assign({}, exam);
      // ensure id
      e.id = e.id || 'ex' + Date.now();
      // ensure adminEmail normalized
      e.adminEmail = (e.adminEmail || '').toLowerCase();
      // ensure courseName present
      e.courseName = e.courseName || '';
      // set exam type (default: subjective)
      e.type = e.type || 'subjective';
      // level and department (for filtering)
      e.level = e.level || null;
      e.department = e.department || null;
      // duration in minutes (time limit for exam)
      e.duration = e.duration || null;
      // for objective exams, store questions array
      if (e.type === 'objective' && !e.questions) e.questions = [];
      // normalize start/end times to ISO strings if possible
      try {
        if (e.startTime) e.startTime = (new Date(e.startTime)).toISOString();
      } catch (err) { e.startTime = null; }
      try {
        if (e.endTime) e.endTime = (new Date(e.endTime)).toISOString();
      } catch (err) { e.endTime = null; }
      exams.push(e);
      localStorage.setItem('lms_exams', JSON.stringify(exams));
      return e;
    },
    seedExams() {
      // Check if exams already exist
      const existing = JSON.parse(localStorage.getItem('lms_exams') || '[]');
      if (existing && existing.length > 0) return;

      // Get sample data
      const admins = this.getAdmins();
      const courses = JSON.parse(localStorage.getItem(STORAGE_COURSES) || '[]');
      
      if (!admins || !admins.length || !courses || !courses.length) return;

      const sampleExams = [];
      const now = new Date();

      // Create sample exams for each admin and course combination
      admins.forEach((admin, aIdx) => {
        courses.slice(0, 2).forEach((course, cIdx) => {
          const levels = ['100', '200', '300'];
          const departments = ['Computer Science', 'Engineering', 'Business'];
          
          levels.forEach((level, lIdx) => {
            const dept = departments[lIdx];
            const startTime = new Date(now.getTime() + (aIdx * 2 + cIdx + 1) * 24 * 3600 * 1000);
            const endTime = new Date(startTime.getTime() + 2 * 3600 * 1000);

            sampleExams.push({
              id: 'exam_' + Date.now() + '_' + aIdx + '_' + cIdx + '_' + lIdx,
              name: `${course.title} - ${level} Level Exam`,
              courseId: course.id,
              courseName: course.title,
              level: level,
              department: dept,
              type: lIdx % 2 === 0 ? 'objective' : 'subjective',
              duration: 60,
              startTime: startTime.toISOString(),
              endTime: endTime.toISOString(),
              adminEmail: admin.email,
              adminName: admin.name || (admin.firstname + ' ' + (admin.surname || '')),
              enrolledStudents: [],
              questions: [],
              questionCount: 50,
              createdAt: new Date().toISOString()
            });
          });
        });
      });

      localStorage.setItem('lms_exams', JSON.stringify(sampleExams));
    },
    // Return exams created by a specific admin
    getExamsByAdmin(adminEmail) {
      const normalized = (adminEmail || '').toLowerCase();
      return this.getExams().filter(e => (e.adminEmail || '').toLowerCase() === normalized);
    },
    // Return exams by level and/or department
    getExamsByLevelAndDept(level, department) {
      return this.getExams().filter(e => {
        const levelMatch = !level || e.level === level;
        const deptMatch = !department || e.department === department;
        return levelMatch && deptMatch;
      });
    },
    // Grade objective exam: compare student answers to correct answers
    gradeObjectiveExam(exam, studentAnswers) {
      if (!exam || exam.type !== 'objective' || !exam.questions) return { score: 0, total: 0, percentage: 0 };
      const questions = exam.questions || [];
      let correct = 0;
      questions.forEach((q, idx) => {
        const studentAns = (studentAnswers && studentAnswers[idx]) || null;
        if (studentAns === q.correctAnswer) correct += 1;
      });
      const total = questions.length;
      const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;
      return { score: correct, total: total, percentage: percentage };
    },
    // Update an exam by id (only allow updating if adminEmail matches when provided)
    updateExam(examId, updates) {
      if (!examId || !updates) return null;
      const exams = this.getExams() || [];
      const idx = exams.findIndex(x => x.id === examId);
      if (idx === -1) return null;
      const existing = exams[idx];
      // If updates.adminEmail provided, ensure case-insensitive equality to existing
      if (updates.adminEmail && (updates.adminEmail || '').toLowerCase() !== (existing.adminEmail || '').toLowerCase()) {
        // don't allow changing owner
        return null;
      }
      const merged = Object.assign({}, existing, updates);
      // normalize times
      try { if (merged.startTime) merged.startTime = (new Date(merged.startTime)).toISOString(); } catch (e) { merged.startTime = null; }
      try { if (merged.endTime) merged.endTime = (new Date(merged.endTime)).toISOString(); } catch (e) { merged.endTime = null; }
      exams[idx] = merged;
      localStorage.setItem('lms_exams', JSON.stringify(exams));
      return merged;
    },
    // Delete exam if it belongs to the given adminEmail (case-insensitive)
    deleteExamByAdmin(examId, adminEmail) {
      if (!examId) return false;
      const normalized = (adminEmail || '').toLowerCase();
      const exams = this.getExams() || [];
      const idx = exams.findIndex(e => e.id === examId && (e.adminEmail || '').toLowerCase() === normalized);
      if (idx === -1) return false;
      exams.splice(idx, 1);
      localStorage.setItem('lms_exams', JSON.stringify(exams));
      return true;
    },
    // Notifications helpers
    getNotifications() {
      return JSON.parse(localStorage.getItem('lms_notifications') || '[]');
    },
    addNotification(adminName, adminEmail, courseId, message, isUrgent = false, level = null, department = null, isGeneral = false) {
      const notifications = this.getNotifications();
      notifications.push({
        id: 'notif_' + Date.now(),
        adminName: adminName,
        adminEmail: adminEmail,
        courseId: courseId,
        message: message,
        isUrgent: isUrgent,
        level: level, // '100', '200', '300', '400', '500', or null for no specific level
        department: department, // department name or null for no specific department
        isGeneral: isGeneral, // true if for all levels/departments
        createdAt: Date.now(),
        read: false
      });
      localStorage.setItem('lms_notifications', JSON.stringify(notifications));
    },
    getUrgentNotifications() {
      return this.getNotifications().filter(n => n.isUrgent === true);
    },
    getUrgentNotificationsByLevelAndDepartment(level, department) {
      return this.getUrgentNotifications().filter(n => 
        n.isGeneral || 
        (n.level === level && n.department === department) ||
        (n.level === level && !n.department) ||
        (!n.level && n.department === department)
      );
    },
    markNotificationAsRead(notificationId) {
      const notifications = this.getNotifications();
      const notif = notifications.find(n => n.id === notificationId);
      if (notif) {
        notif.read = true;
      }
      localStorage.setItem('lms_notifications', JSON.stringify(notifications));
    },
    deleteNotification(notificationId) {
      let notifications = this.getNotifications();
      notifications = notifications.filter(n => n.id !== notificationId);
      localStorage.setItem('lms_notifications', JSON.stringify(notifications));
    },
    seedNotifications() {
      const existing = JSON.parse(localStorage.getItem('lms_notifications') || '[]');
      if (existing && existing.length) return;
      const admins = this.getAdmins();
      if (!admins || !admins.length) return;
      const courses = JSON.parse(localStorage.getItem(STORAGE_COURSES) || '[]');
      const sampleNotifications = [
        { msg: 'Important: Assignment deadline extended by 2 days', urgent: true, level: '100', dept: null, general: false },
        { msg: 'Exam rescheduled to next Friday', urgent: true, level: '200', dept: null, general: false },
        { msg: 'New course material uploaded', urgent: false, level: null, dept: null, general: false },
        { msg: 'Grading completed for last week\'s exam', urgent: false, level: '300', dept: null, general: false },
        { msg: '⚠️ Class cancelled tomorrow due to maintenance', urgent: true, level: null, dept: null, general: true },
        { msg: 'Important system update - Please read', urgent: true, level: null, dept: null, general: true }
      ];
      const notifications = [];
      admins.forEach((admin, aIdx) => {
        const course = courses[aIdx % courses.length];
        const notif = sampleNotifications[aIdx % sampleNotifications.length];
        notifications.push({
          id: 'notif_' + Date.now() + '_' + aIdx,
          adminName: admin.name || (admin.firstname + ' ' + (admin.surname || '')),
          adminEmail: admin.email,
          courseId: course.id,
          message: notif.msg,
          isUrgent: notif.urgent,
          level: notif.level,
          department: notif.dept,
          isGeneral: notif.general,
          createdAt: Date.now() - Math.random() * 24 * 3600 * 1000,
          read: false
        });
      });
      localStorage.setItem('lms_notifications', JSON.stringify(notifications));
    }
  };

  // Student progress & stats helpers
  const lmsProgress = {
    getCourseProgress(username, courseId) {
      const results = JSON.parse(localStorage.getItem(STORAGE_RESULTS) || '{}');
      const userResults = results[username] || {};
      const courseResult = userResults[courseId] || { enrolledAt: null, score: null };
      // consider a course completed if a score exists OR completedLessons equals/ exceeds total lessons
      let isCompleted = courseResult.score !== null && courseResult.score !== undefined;
      try {
        const courses = JSON.parse(localStorage.getItem(STORAGE_COURSES) || '[]');
        const course = (courses || []).find(c => c.id === courseId);
        const totalLessons = course && course.lessons ? (Array.isArray(course.lessons) ? course.lessons.length : (course.lessons || 0)) : (course.totalLessons || 8);
        const completedLessons = courseResult.completedLessons || 0;
        if (!isCompleted && totalLessons > 0 && completedLessons >= totalLessons) {
          isCompleted = true;
        }
      } catch (e) { /* ignore */ }
      return {
        courseId: courseId,
        isEnrolled: courseResult.enrolledAt !== null && courseResult.enrolledAt !== undefined,
        isCompleted: isCompleted,
        score: courseResult.score || 0,
        status: isCompleted ? 'Completed' : (courseResult.enrolledAt ? 'In Progress' : 'Not Started')
      };
    },
    getOverallStats(username) {
      const results = JSON.parse(localStorage.getItem(STORAGE_RESULTS) || '{}');
      const userResults = results[username] || {};
      const courses = JSON.parse(localStorage.getItem(STORAGE_COURSES) || '[]');

      let taken = 0, completed = 0, totalScore = 0;
      courses.forEach(c => {
        const cr = userResults[c.id];
        if (cr && cr.enrolledAt) {
          taken += 1;
          if (cr.score !== null && cr.score !== undefined) {
            completed += 1;
            totalScore += cr.score;
          }
        }
      });
      const avgPerf = completed > 0 ? Math.round(totalScore / completed) : 0;
      return { taken, completed, avgPerf };
    }
    ,
    // step progress helpers (for step-by-step course materials)
    setStepProgress(username, courseId, stepIndex) {
      if (!username || !courseId) return false;
      const results = JSON.parse(localStorage.getItem(STORAGE_RESULTS) || '{}');
      results[username] = results[username] || {};
      results[username][courseId] = results[username][courseId] || { enrolledAt: Date.now(), completedLessons: 0 };
      results[username][courseId].currentStep = stepIndex;
      localStorage.setItem(STORAGE_RESULTS, JSON.stringify(results));
      return true;
    },
    getStepProgress(username, courseId) {
      if (!username || !courseId) return null;
      const results = JSON.parse(localStorage.getItem(STORAGE_RESULTS) || '{}');
      const user = results[username] || {};
      const courseRes = user[courseId] || {};
      return courseRes.currentStep !== undefined ? courseRes.currentStep : null;
    }
  };

  // expose to window for simple page scripts
  window.lmsAuth = lmsAuth;
  window.lmsApp = lmsApp;
  window.lmsProgress = lmsProgress;

  // expose convenient global wrappers for inline handlers and other pages
  try {
    window.uploadAdminPic = function(file){ return (window.lmsApp && lmsApp.uploadAdminPic) ? lmsApp.uploadAdminPic(file) : null; };
    window.uploadStudentPic = function(file){ return (window.lmsApp && lmsApp.uploadStudentPic) ? lmsApp.uploadStudentPic(file) : null; };
    window.uploadProfilePic = function(file){ return (window.lmsApp && lmsApp.uploadProfilePic) ? lmsApp.uploadProfilePic(file) : null; };
    window.loadProfilePic = function(){ return (window.lmsApp && lmsApp.loadProfilePic) ? lmsApp.loadProfilePic() : Promise.resolve(null); };
    window.loadAdminPic = function(){ return (window.lmsApp && lmsApp.loadAdminPic) ? lmsApp.loadAdminPic() : Promise.resolve(null); };
  } catch(e) {}


  // seed on load
  // ensure master accounts exist first so seeded data can be owned by them
  try { seedMasterAccounts(); } catch (e) { /* ignore */ }
  seedCourses();
  window.lmsApp && window.lmsApp.seedExams && window.lmsApp.seedExams();
  window.lmsApp && window.lmsApp.seedNotifications && window.lmsApp.seedNotifications();
})();

