(function(){
  // Supabase client wrapper with localStorage fallback
  // Usage: include this script on pages (after Supabase JS) and use `window.SupabaseClient` or `window.supabaseClient` methods.
  // This file creates non-breaking aliases so both `supabase` and `Supabase` spellings work at runtime.
  
  
  
})();

(function(){
  // The real implementation follows below (kept inside an IIFE to allow alias comments above)
})();

// Actual implementation (kept for backward-compatible loading order)
// Supabase client wrapper with localStorage fallback
// Usage: include this script on pages (after Supabase JS) and use `window.SupabaseClient` or `window.supabaseClient` methods.
(function(){
  const SUPABASE_URL = 'https://mpqzzmekoptauosqkekj.supabase.co';
  const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1wcXp6bWVrb3B0YXVvc3FrZWtqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQxODk4OTQ5NywiZXhwIjoyMDc5NzY1NDk3fQ.xcd0OLF5cMPpMyBV7B1hJVnUOqHPZzhuNnxa9B-zDKA';

  function hasSupabase() {
    return !!(window.supabase && window.supabase.createClient);
  }

  let client = null;
  if (hasSupabase()) {
    try { client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY); } catch (e) { console.warn('Supabase init failed', e); client = null; }
  }

  // expose a capitalized alias for the Supabase library if present
  try { if (window && window.supabase) window.Supabase = window.supabase; } catch (e) {}

  // Helpers for localStorage fallback
  const LS = {
    coursesKey: 'lms_courses',
    examsKey: 'lms_exams',
    messagesKey: 'lms_messages',
    gradesKey: 'lms_grades',
    read(key){ try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch(e){ return []; } },
    write(key, v){ try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch(e){ return false; } }
  };

  async function fromSupabase(table){
    if (!client) return { data: null, error: new Error('No supabase client') };
    try {
      const res = await client.from(table).select('*');
      return res;
    } catch (e) { return { data: null, error: e }; }
  }

  async function insertSupabase(table, payload){
    if (!client) return { data: null, error: new Error('No supabase client') };
    try { return await client.from(table).insert(payload).select(); } catch (e) { return { data: null, error: e }; }
  }

  async function updateSupabase(table, idField, idValue, updates){
    if (!client) return { data: null, error: new Error('No supabase client') };
    try { return await client.from(table).update(updates).eq(idField, idValue).select(); } catch (e) { return { data: null, error: e }; }
  }

  async function deleteSupabase(table, idField, idValue){
    if (!client) return { data: null, error: new Error('No supabase client') };
    try { return await client.from(table).delete().eq(idField, idValue); } catch (e) { return { data: null, error: e }; }
  }

  window.supabaseClient = {
    ready: !!client,
    rawClient: client,

    // Courses
    async getCourses(){
      if (client) {
        const r = await fromSupabase('courses');
        if (!r.error) return r.data || [];
        console.warn('getCourses Supabase error, falling back', r.error);
      }
      return LS.read(LS.coursesKey);
    },
    async addCourse(course){
      if (client) {
        const r = await insertSupabase('courses', course);
        if (!r.error) return (r.data && r.data[0]) || null;
        console.warn('addCourse Supabase error, falling back', r.error);
      }
      const list = LS.read(LS.coursesKey);
      const c = Object.assign({}, course, { id: course.id || ('c' + Date.now()), createdAt: Date.now() });
      list.push(c); LS.write(LS.coursesKey, list); return c;
    },

    // Save course using authenticated user as creator (preferred for admin flows)
    async saveCourse(courseData){
      // courseData: { course_code, course_title, unit, level, desc, lessons, ownerEmail }
      if (client) {
        try {
          // get current authenticated user (supabase v2)
          let created_by = null;
          try {
            const userRes = await client.auth.getUser();
            if (userRes && userRes.data && userRes.data.user) created_by = userRes.data.user.id;
          } catch (e) { /* ignore auth errors */ }

          const payload = Object.assign({}, courseData, { created_by: created_by, created_at: courseData.created_at || Date.now() });
          // insert into canonical `courses` table
          const r = await insertSupabase('courses', payload);
          if (!r.error) return { success: true, data: (r.data && r.data[0]) || null };
          return { success: false, error: r.error };
        } catch (e) { return { success: false, error: e }; }
      }
      // fallback to localStorage
      try {
        const list = LS.read(LS.coursesKey);
        const c = Object.assign({}, courseData, { id: courseData.id || ('c' + Date.now()), created_at: courseData.created_at || Date.now(), created_by: courseData.created_by || null });
        list.push(c); LS.write(LS.coursesKey, list);
        return { success: true, data: c };
      } catch (e) { return { success: false, error: e }; }
    },
    async updateCourse(id, updates){
      if (client) {
        const r = await updateSupabase('courses','id',id,updates);
        if (!r.error) return (r.data && r.data[0]) || null;
        console.warn('updateCourse Supabase error, falling back', r.error);
      }
      const list = LS.read(LS.coursesKey).map(c => c.id === id ? Object.assign({}, c, updates) : c);
      LS.write(LS.coursesKey, list); return list.find(c=>c.id===id) || null;
    },
    async deleteCourse(id){
      if (client) {
        const r = await deleteSupabase('courses','id',id);
        if (!r.error) return true;
        console.warn('deleteCourse Supabase error, falling back', r.error);
      }
      const list = LS.read(LS.coursesKey).filter(c => c.id !== id);
      LS.write(LS.coursesKey, list); return true;
    },

    // Exams
    async getExamsByCourse(courseId){
      if (client) {
        try {
          const res = await client.from('exams').select('*').eq('courseId', courseId);
          if (!res.error) return res.data || [];
        } catch(e){ console.warn('getExamsByCourse supabase failed', e); }
      }
      return (LS.read(LS.examsKey) || []).filter(x => x.courseId === courseId);
    },
    async addExam(exam){
      if (client) {
        const r = await insertSupabase('exams', exam);
        if (!r.error) return (r.data && r.data[0]) || null;
        console.warn('addExam Supabase error, falling back', r.error);
      }
      const list = LS.read(LS.examsKey);
      const e = Object.assign({}, exam, { id: exam.id || ('ex' + Date.now()), createdAt: Date.now() });
      list.push(e); LS.write(LS.examsKey, list); return e;
    },
    async updateExam(id, updates){
      if (client) {
        const r = await updateSupabase('exams','id',id,updates);
        if (!r.error) return (r.data && r.data[0]) || null;
        console.warn('updateExam Supabase error, falling back', r.error);
      }
      const list = LS.read(LS.examsKey).map(x => x.id === id ? Object.assign({}, x, updates) : x);
      LS.write(LS.examsKey, list); return list.find(x=>x.id===id) || null;
    },
    async deleteExam(id){
      if (client) {
        const r = await deleteSupabase('exams','id',id);
        if (!r.error) return true;
        console.warn('deleteExam Supabase error, falling back', r.error);
      }
      const list = LS.read(LS.examsKey).filter(x => x.id !== id);
      LS.write(LS.examsKey, list); return true;
    },

    // Messages
    async getMessages(threadId){
      if (client) {
        try {
          const q = client.from('messages').select('*');
          if (threadId) q.eq('threadId', threadId);
          const res = await q.order('createdAt',{ascending:false});
          if (!res.error) return res.data || [];
        } catch(e){ console.warn('getMessages supabase failed', e); }
      }
      const all = LS.read(LS.messagesKey) || [];
      if (threadId) return all.filter(m => m.threadId === threadId).sort((a,b)=> b.createdAt - a.createdAt);
      return all.sort((a,b)=> b.createdAt - a.createdAt);
    },
    async postMessage(message){
      // message: { threadId?, from, content, attachments?, createdAt }
      if (client) {
        const r = await insertSupabase('messages', message);
        if (!r.error) return (r.data && r.data[0]) || null;
        console.warn('postMessage Supabase error, falling back', r.error);
      }
      const list = LS.read(LS.messagesKey);
      const m = Object.assign({}, message, { id: message.id || ('msg' + Date.now()), createdAt: message.createdAt || Date.now() });
      list.push(m); LS.write(LS.messagesKey, list); return m;
    },

    // Grading: record grade for an exam attempt
    async gradeExam(attemptId, gradeObj){
      // gradeObj: { score, grader, comments }
      if (client) {
        const r = await insertSupabase('grades', { attemptId, ...gradeObj });
        if (!r.error) return (r.data && r.data[0]) || null;
        console.warn('gradeExam Supabase error, falling back', r.error);
      }
      const list = LS.read(LS.gradesKey);
      const g = Object.assign({}, gradeObj, { id: gradeObj.id || ('gr' + Date.now()), attemptId, createdAt: Date.now() });
      list.push(g); LS.write(LS.gradesKey, list); return g;
    },

    // Utility: try to synchronize local caches into supabase when connection restored
    async syncLocalToSupabase(){
      if (!client) return false;
      // naive sync: push local courses/exams/messages/grades to supabase if they don't have an "_synced" flag
      try {
        const toSync = ['courses','exams','messages','grades'];
        for (const t of toSync) {
          const key = t === 'courses' ? LS.coursesKey : t === 'exams' ? LS.examsKey : t === 'messages' ? LS.messagesKey : LS.gradesKey;
          const data = LS.read(key) || [];
          for (const row of data) {
            if (row._synced) continue;
            try {
              await insertSupabase(t, row);
              row._synced = true;
            } catch(e) { console.warn('sync row failed', e); }
          }
          LS.write(key, data);
        }
        return true;
      } catch(e){ console.error('syncLocalToSupabase failed', e); return false; }
    }
  };

  // non-breaking alias for capitalized name
  try { if (window && window.supabaseClient) window.SupabaseClient = window.supabaseClient; } catch (e) {}

})();
