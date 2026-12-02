(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  };
  const formatDate = (iso, opts={weekday:"short",month:"short",day:"numeric"}) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, opts);
  const escapeHTML = (value="") => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let supabase = null, currentUser = null, profile = null;
  let tasks = [], habits = [], logs = [];
  let activeView = "overview", activeFilter = "all", selectedCalendarDate = todayISO();
  let calendarCursor = new Date();
  let isSignup = false;

  function toast(message) {
    const el = $("toast"); el.textContent = message; el.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 2800);
  }
  function configured() {
    const c = window.APP_CONFIG || {};
    return c.SUPABASE_URL && c.SUPABASE_ANON_KEY &&
      !c.SUPABASE_URL.includes("YOUR_") && !c.SUPABASE_ANON_KEY.includes("YOUR_");
  }
  function setAuthMode(signup) {
    isSignup = signup;
    $("auth-title").textContent = signup ? "Create your account" : "Welcome back";
    $("auth-subtitle").textContent = signup ? "Set up your personal workspace in a moment." : "Sign in to continue to your agenda.";
    $("auth-eyebrow").textContent = signup ? "START YOUR WORKSPACE" : "YOUR PERSONAL WORKSPACE";
    $("name-wrap").classList.toggle("hidden", !signup);
    $("auth-name").required = signup;
    $("auth-submit").innerHTML = signup ? 'Create account <span>→</span>' : 'Sign in <span>→</span>';
    $("auth-switch-copy").textContent = signup ? "Already have an account?" : "New to dayplan?";
    $("auth-switch").textContent = signup ? "Sign in" : "Create an account";
    $("forgot-btn").classList.toggle("hidden", signup);
  }
  function showApp() {
    $("auth-screen").classList.add("hidden"); $("app-shell").classList.remove("hidden");
    const name = profile?.full_name || currentUser?.user_metadata?.full_name || currentUser?.email?.split("@")[0] || "Friend";
    $("user-name").textContent = name; $("user-email").textContent = currentUser.email;
    $("user-avatar").textContent = name.trim().charAt(0).toUpperCase();
    $("profile-name").value = name; $("profile-email").textContent = currentUser.email;
    renderAll();
  }
  function showAuth() { $("app-shell").classList.add("hidden"); $("auth-screen").classList.remove("hidden"); }
  async function loadData() {
    const [t,h,l,p] = await Promise.all([
      supabase.from("activities").select("*").order("date").order("start_time"),
      supabase.from("habits").select("*").order("created_at"),
      supabase.from("habit_logs").select("*"),
      supabase.from("profiles").select("*").eq("id", currentUser.id).maybeSingle()
    ]);
    for (const r of [t,h,l,p]) if (r.error) throw r.error;
    tasks = t.data || []; habits = h.data || []; logs = l.data || []; profile = p.data || null;
  }
  async function refresh() { await loadData(); renderAll(); }
  async function authSubmit(e) {
    e.preventDefault();
    if (!configured()) return toast("Add your Supabase URL and anon key in js/config.js first.");
    const email = $("auth-email").value.trim(), password = $("auth-password").value;
    $("auth-submit").disabled = true;
    try {
      if (isSignup) {
        const full_name = $("auth-name").value.trim();
        const {data,error} = await supabase.auth.signUp({email,password,options:{data:{full_name}}});
        if (error) throw error;
        if (data.session) toast("Account created. Welcome!");
        else toast("Account created. Check your email to confirm, then sign in.");
      } else {
        const {error} = await supabase.auth.signInWithPassword({email,password});
        if (error) throw error;
      }
    } catch (err) { toast(err.message || "Authentication failed."); }
    finally { $("auth-submit").disabled = false; }
  }
  async function addTask(e) {
    e.preventDefault();
    const id = $("task-id").value;
    const payload = {
      user_id: currentUser.id, title: $("task-title").value.trim(),
      description: $("task-description").value.trim() || null,
      date: $("task-date").value, start_time: $("task-time").value || null,
      category: $("task-category").value, priority: $("task-priority").value
    };
    try {
      const result = id ? await supabase.from("activities").update(payload).eq("id",id) :
        await supabase.from("activities").insert(payload);
      if (result.error) throw result.error;
      closeModals(); await refresh(); toast(id ? "Task updated." : "Task added.");
    } catch(err) { toast(err.message || "Could not save task."); }
  }
  function openTask(task=null, date=todayISO()) {
    $("task-form").reset(); $("task-id").value = task?.id || "";
    $("task-modal-title").textContent = task ? "Edit task" : "Add a task";
    $("task-title").value = task?.title || ""; $("task-description").value = task?.description || "";
    $("task-date").value = task?.date || date; $("task-time").value = task?.start_time || "";
    $("task-category").value = task?.category || "Personal"; $("task-priority").value = task?.priority || "medium";
    $("task-modal").classList.remove("hidden"); $("task-title").focus();
  }
  async function toggleTask(id, completed) {
    const {error} = await supabase.from("activities").update({completed}).eq("id",id);
    if (error) return toast(error.message); await refresh();
  }
  async function deleteTask(id) {
    if (!confirm("Delete this task? This cannot be undone.")) return;
    const {error} = await supabase.from("activities").delete().eq("id",id);
    if (error) return toast(error.message); await refresh(); toast("Task deleted.");
  }
  async function addHabit(e) {
    e.preventDefault(); const id = $("habit-id").value;
    const payload = {user_id:currentUser.id,name:$("habit-name").value.trim(),icon:$("habit-icon").value};
    const result = id ? await supabase.from("habits").update(payload).eq("id",id) : await supabase.from("habits").insert(payload);
    if (result.error) return toast(result.error.message);
    closeModals(); await refresh(); toast(id ? "Habit updated." : "Habit added.");
  }
  function openHabit(habit=null) {
    $("habit-form").reset(); $("habit-id").value = habit?.id || "";
    $("habit-modal-title").textContent = habit ? "Edit habit" : "Add a habit";
    $("habit-name").value = habit?.name || ""; $("habit-icon").value = habit?.icon || "✦";
    $("habit-modal").classList.remove("hidden"); $("habit-name").focus();
  }
  function isHabitDone(id, date=todayISO()) { return logs.some(x => x.habit_id===id && x.completed_on===date); }
  async function toggleHabit(id) {
    const done = isHabitDone(id);
    const result = done
      ? await supabase.from("habit_logs").delete().eq("habit_id",id).eq("completed_on",todayISO())
      : await supabase.from("habit_logs").insert({user_id:currentUser.id,habit_id:id,completed_on:todayISO()});
    if (result.error) return toast(result.error.message); await refresh();
  }
  async function deleteHabit(id) {
    if (!confirm("Delete this habit and its check-ins?")) return;
    const {error} = await supabase.from("habits").delete().eq("id",id);
    if (error) return toast(error.message); await refresh(); toast("Habit deleted.");
  }
  function closeModals() { document.querySelectorAll(".modal-backdrop").forEach(x=>x.classList.add("hidden")); }
  function taskMarkup(task) {
    const done = task.completed;
    const time = task.start_time ? task.start_time.slice(0,5) : "Any time";
    return `<div class="task-row ${done?"completed":""}">
      <button class="task-check ${done?"done":""}" data-action="toggle-task" data-id="${task.id}" aria-label="Mark task ${done?"pending":"complete"}">${done?"✓":""}</button>
      <div class="task-main"><div class="task-title">${escapeHTML(task.title)}</div><div class="task-meta"><span>${escapeHTML(time)}</span><span>·</span><span>${escapeHTML(task.category||"Personal")}</span></div></div>
      <span class="priority ${escapeHTML(task.priority||"medium")}">${escapeHTML(task.priority||"medium")}</span>
      <div class="task-actions"><button class="mini-action" data-action="edit-task" data-id="${task.id}" aria-label="Edit">✎</button><button class="mini-action" data-action="delete-task" data-id="${task.id}" aria-label="Delete">×</button></div>
    </div>`;
  }
  function empty(message) { return `<div class="empty-state"><span>✧</span>${message}</div>`; }
  function renderOverview() {
    const today = todayISO(), todays = tasks.filter(t=>t.date===today), completed=todays.filter(t=>t.completed).length;
    const pct = todays.length ? Math.round(completed/todays.length*100) : 0;
    $("stat-total").textContent=todays.length; $("stat-completed").textContent=completed;
    $("stat-pending").textContent=todays.length-completed; $("stat-progress").textContent=pct+"%";
    $("progress-fill").style.width=pct+"%";
    const hour=new Date().getHours(), greeting=hour<12?"Good morning":hour<18?"Good afternoon":"Good evening";
    $("welcome-title").textContent=greeting+", "+(profile?.full_name?.split(" ")[0]||"friend")+".";
    $("greeting").textContent="YOUR DAY AT A GLANCE";
    $("full-date").textContent=formatDate(today,{weekday:"long",month:"long",day:"numeric",year:"numeric"});
    $("today-list").innerHTML=todays.length?todays.sort((a,b)=>(a.start_time||"").localeCompare(b.start_time||"")).map(taskMarkup).join(""):empty("Nothing planned for today. Add a task to get started.");
    $("today-habits").innerHTML=habits.length?habits.map(h=>`<div class="habit-mini"><div class="habit-emoji">${escapeHTML(h.icon||"✦")}</div><span class="habit-mini-name">${escapeHTML(h.name)}</span><button class="habit-check ${isHabitDone(h.id)?"done":""}" data-action="toggle-habit" data-id="${h.id}">${isHabitDone(h.id)?"✓":""}</button></div>`).join(""):empty("Add a habit to start building consistency.");
    const upcoming=tasks.filter(t=>t.date>=today&&!t.completed).sort((a,b)=>(a.date+a.start_time).localeCompare(b.date+b.start_time)).slice(0,3);
    $("upcoming-list").innerHTML=upcoming.length?upcoming.map(t=>`<div class="upcoming-item"><div class="upcoming-date">${formatDate(t.date,{month:"short",day:"numeric"})}</div><strong>${escapeHTML(t.title)}</strong><small>${escapeHTML(t.start_time?.slice(0,5)||"Any time")} · ${escapeHTML(t.category||"Personal")}</small></div>`).join(""):empty("No upcoming tasks yet.");
  }
  function renderAgenda() {
    const date=$("agenda-date").value, q=$("task-search").value.toLowerCase();
    let list=tasks.filter(t=>(!date||t.date===date)&&(`${t.title} ${t.description||""} ${t.category||""}`).toLowerCase().includes(q));
    if(activeFilter==="pending")list=list.filter(t=>!t.completed); if(activeFilter==="completed")list=list.filter(t=>t.completed);
    list.sort((a,b)=>(a.date+(a.start_time||"")).localeCompare(b.date+(b.start_time||"")));
    $("all-tasks-list").innerHTML=list.length?list.map(t=>`<div class="task-row ${t.completed?"completed":""}"><button class="task-check ${t.completed?"done":""}" data-action="toggle-task" data-id="${t.id}">${t.completed?"✓":""}</button><div class="task-main"><div class="task-title">${escapeHTML(t.title)}</div><div class="task-meta"><span>${formatDate(t.date,{month:"short",day:"numeric",year:"numeric"})}</span><span>·</span><span>${escapeHTML(t.start_time?.slice(0,5)||"Any time")}</span><span>·</span><span>${escapeHTML(t.category||"Personal")}</span></div>${t.description?`<div class="task-meta">${escapeHTML(t.description)}</div>`:""}</div><span class="priority ${escapeHTML(t.priority||"medium")}">${escapeHTML(t.priority||"medium")}</span><div class="task-actions"><button class="mini-action" data-action="edit-task" data-id="${t.id}">✎</button><button class="mini-action" data-action="delete-task" data-id="${t.id}">×</button></div></div>`).join(""):empty("No tasks match this view. Add a task or change your filters.");
  }
  function renderCalendar() {
    const y=calendarCursor.getFullYear(),m=calendarCursor.getMonth();
    $("calendar-month").textContent=calendarCursor.toLocaleDateString(undefined,{month:"long",year:"numeric"});
    const first=new Date(y,m,1), start=(first.getDay()+6)%7, days=new Date(y,m+1,0).getDate(), prevDays=new Date(y,m,0).getDate();
    const weekdays=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
    let html=weekdays.map(d=>`<div class="calendar-weekday">${d}</div>`).join("");
    for(let i=0;i<42;i++){
      let day,month=m,year=y,muted=false;
      if(i<start){day=prevDays-start+i+1;month=m-1;muted=true;} else if(i>=start+days){day=i-start-days+1;month=m+1;muted=true;} else day=i-start+1;
      const dt=new Date(year,month,day), iso=`${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,"0")}-${String(dt.getDate()).padStart(2,"0")}`;
      const count=tasks.filter(t=>t.date===iso).length;
      html+=`<button class="calendar-day ${muted?"muted":""} ${iso===todayISO()?"today":""} ${iso===selectedCalendarDate?"selected":""}" data-date="${iso}"><span class="day-number">${day}</span>${count?`<div class="day-dots"><i></i><i></i><i></i></div><div class="day-count">${count} task${count===1?"":"s"}</div>`:""}</button>`;
    }
    $("calendar-grid").innerHTML=html; renderSelectedDay();
  }
  function renderSelectedDay() {
    $("selected-date-title").textContent=formatDate(selectedCalendarDate,{weekday:"long",month:"long",day:"numeric"});
    const list=tasks.filter(t=>t.date===selectedCalendarDate).sort((a,b)=>(a.start_time||"").localeCompare(b.start_time||""));
    $("selected-day-list").innerHTML=list.length?list.map(taskMarkup).join(""):empty("No plans for this date.");
  }
  function renderHabits() {
    $("habit-count").textContent=`${habits.length} habit${habits.length===1?"":"s"}`;
    $("habits-grid").innerHTML=habits.length?habits.map(h=>{
      const done=isHabitDone(h.id), days=logs.filter(l=>l.habit_id===h.id).length;
      return `<article class="habit-card"><div class="habit-card-top"><div class="habit-card-icon">${escapeHTML(h.icon||"✦")}</div><button class="more-menu" data-action="habit-menu" data-id="${h.id}" aria-label="Habit options">···</button></div><h3>${escapeHTML(h.name)}</h3><p>${days} total check-in${days===1?"":"s"} recorded</p><div class="habit-card-bottom"><span class="habit-streak">${done?"Completed today":"Check in for today"}</span><button class="task-check ${done?"done":""}" data-action="toggle-habit" data-id="${h.id}">${done?"✓":""}</button></div></article>`;
    }).join(""):empty("No habits yet. Start with one small routine.");
  }
  function renderAll() {
    const now=new Date(); $("top-date").textContent=now.toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});
    renderOverview();renderAgenda();renderCalendar();renderHabits();
  }
  function navigate(view) {
    activeView=view; document.querySelectorAll(".view").forEach(v=>v.classList.remove("active-view"));
    $("view-"+view).classList.add("active-view");
    document.querySelectorAll(".nav-item[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===view));
    $("page-label").textContent={overview:"Overview",agenda:"My agenda",calendar:"Calendar",habits:"Habits"}[view];
    $("sidebar").classList.remove("open");
  }
  function bindEvents() {
    $("auth-form").addEventListener("submit",authSubmit);
    $("auth-switch").addEventListener("click",()=>setAuthMode(!isSignup));
    $("forgot-btn").addEventListener("click",async()=>{
      const email=$("auth-email").value.trim(); if(!email)return toast("Enter your email address first.");
      const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:location.href});
      toast(error?error.message:"Password reset email sent.");
    });
    $("task-form").addEventListener("submit",addTask); $("habit-form").addEventListener("submit",addHabit);
    $("profile-btn").addEventListener("click",()=>$("profile-modal").classList.remove("hidden"));
    $("profile-form").addEventListener("submit",async e=>{
      e.preventDefault();const full_name=$("profile-name").value.trim();
      const {error}=await supabase.from("profiles").upsert({id:currentUser.id,full_name});
      if(error)return toast(error.message);profile={...(profile||{}),full_name};showApp();$("profile-modal").classList.add("hidden");toast("Profile updated.");
    });
    $("logout-btn").addEventListener("click",async()=>{await supabase.auth.signOut();});
    document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.view)));
    document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.go)));
    $("quick-add").addEventListener("click",()=>openTask());$("agenda-add").addEventListener("click",()=>openTask());$("selected-day-add").addEventListener("click",()=>openTask(null,selectedCalendarDate));
    $("habit-add").addEventListener("click",()=>openHabit());
    document.querySelectorAll(".close-modal").forEach(b=>b.addEventListener("click",closeModals));
    document.querySelectorAll(".modal-backdrop").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)closeModals();}));
    $("task-search").addEventListener("input",renderAgenda);$("agenda-date").addEventListener("change",renderAgenda);
    document.querySelectorAll(".filter-tab").forEach(b=>b.addEventListener("click",()=>{activeFilter=b.dataset.filter;document.querySelectorAll(".filter-tab").forEach(x=>x.classList.toggle("active",x===b));renderAgenda();}));
    $("prev-month").addEventListener("click",()=>{calendarCursor.setMonth(calendarCursor.getMonth()-1);renderCalendar();});
    $("next-month").addEventListener("click",()=>{calendarCursor.setMonth(calendarCursor.getMonth()+1);renderCalendar();});
    $("today-month").addEventListener("click",()=>{calendarCursor=new Date();selectedCalendarDate=todayISO();renderCalendar();});
    $("calendar-grid").addEventListener("click",e=>{const b=e.target.closest("[data-date]");if(!b)return;selectedCalendarDate=b.dataset.date;renderCalendar();});
    $("theme-toggle").addEventListener("click",()=>{document.body.classList.toggle("dark");localStorage.setItem("dayplan-theme",document.body.classList.contains("dark")?"dark":"light");});
    $("menu-toggle").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
    document.body.addEventListener("click",async e=>{
      const b=e.target.closest("[data-action]");if(!b)return;
      const id=b.dataset.id, action=b.dataset.action;
      if(action==="toggle-task"){const task=tasks.find(t=>t.id===id);if(task)await toggleTask(id,!task.completed);}
      if(action==="edit-task"){const task=tasks.find(t=>t.id===id);if(task)openTask(task);}
      if(action==="delete-task")await deleteTask(id);
      if(action==="toggle-habit")await toggleHabit(id);
      if(action==="habit-menu"){const h=habits.find(x=>x.id===id);if(h&&confirm(`Edit "${h.name}"? Choose OK to edit, Cancel to delete.`))openHabit(h);else if(h)await deleteHabit(id);}
    });
  }
  async function init() {
    bindEvents();
    if(localStorage.getItem("dayplan-theme")==="dark")document.body.classList.add("dark");
    $("task-date").value=todayISO();$("agenda-date").value="";
    if(!configured()||!window.supabase){$("setup-warning").classList.remove("hidden");setAuthMode(false);showAuth();return;}
    supabase=window.supabase.createClient(window.APP_CONFIG.SUPABASE_URL,window.APP_CONFIG.SUPABASE_ANON_KEY);
    supabase.auth.onAuthStateChange(async(_event,session)=>{
      currentUser=session?.user||null;
      if(currentUser){
        try{await loadData();showApp();}
        catch(err){toast("Could not load your data: "+err.message);showAuth();}
      }else{showAuth();}
    });
    const {data:{session}}=await supabase.auth.getSession();
    if(session){currentUser=session.user;try{await loadData();showApp();}catch(err){toast(err.message);}}
    else showAuth();
  }
  document.addEventListener("DOMContentLoaded",init);
})();
