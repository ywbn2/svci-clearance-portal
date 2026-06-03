# Real-Time Implementation Comparison: Approvals vs Requirements

## Executive Summary

The system implements two **fundamentally different** real-time synchronization mechanisms that explain why approvals work seamlessly while requirements require manual refresh:

| Aspect | Approvals | Requirements |
|--------|-----------|--------------|
| **Flow Type** | RPC + Direct State | Direct INSERT + Listener Only |
| **Update Path** | `students` table | `requirements` table |
| **Real-Time Channel** | `rt-system-updates` | `rt-system-updates` (same) |
| **Local State Update** | ✅ Immediate (after RPC) | ✅ Component-local only |
| **Listener Enabled** | ✅ Yes | ✅ Yes |
| **Double Confirmation** | ✅ RPC return + Listener | ❌ Listener only |
| **Fallback** | Local state from RPC | None |
| **Works in Real-Time** | ✅ Yes | ⚠️ Yes (in theory) |
| **Actual Behavior** | Instant updates across tabs | Requires page refresh |

---

## Part 1: CLEARANCE APPROVALS (Signatories & Validators)

### 1.1 How Approvals Are Submitted

**File:** [src/pages/signatory/SignatoryStudentsPage.jsx](src/pages/signatory/SignatoryStudentsPage.jsx#L443-L475)

```jsx
const toggleClearance = async (student) => {
  const office = currentUser?.office;
  const currentStatus = getCurrentClearanceStatus(student);
  const newStatus = currentStatus === 'Pending' ? 'Cleared' : 'Pending';

  // User enters secret key in modal
  const enteredKey = await requestSecretKey(student);
  if (!enteredKey) return;

  // ▶▶▶ EXECUTE RPC ON DATABASE ◀◀◀
  const { data, error } = await supabase.rpc('verify_and_sign_clearance', {
    p_signatory_email: currentUser?.email,
    p_student_id: student.id,
    p_entered_key: enteredKey,
    p_office_name: office,
    p_action: newStatus
  });

  if (error) {
    showToast(error.message, 'error');
  } else if (data.success) {
    // ▶▶▶ IMMEDIATE LOCAL STATE UPDATE ◀◀◀
    setStudents(prev => prev.map(s => 
      s.id === student.id 
        ? { ...s, office_clearances: { ...(s.office_clearances || {}), [savedKey]: newStatus } }
        : s
    ));
    showToast(`${student.name} — ${office}: ${newStatus}!`);
  }
};
```

**Key Points:**
1. **Uses RPC function:** `verify_and_sign_clearance` (server-side authorization)
2. **Modifies database:** Updates `students.office_clearances` JSONB field
3. **Gets immediate response:** RPC returns confirmation with the exact key it wrote
4. **Updates local state immediately:** `setStudents()` called right after RPC succeeds

### 1.2 What Supabase Table is Involved

**Table:** `students`

**Fields Updated:**
- `office_clearances` (JSONB): `{ "Department Treasurer": "Cleared", "SAO": "Cleared", ... }`
- `updated_at` (timestamp)

**Example Record Change:**
```json
BEFORE:
{
  "id": "202618",
  "office_clearances": { "Department Treasurer": "Pending", "SAO": "Pending" },
  "name": "John Doe"
}

AFTER (Treasurer approves):
{
  "id": "202618", 
  "office_clearances": { "Department Treasurer": "Cleared", "SAO": "Pending" },
  "name": "John Doe"
}
```

### 1.3 Real-Time Listeners for Approval Changes

**File:** [src/context/AppContext.jsx](src/context/AppContext.jsx#L500-L513)

```jsx
// ▼▼▼ SINGLE CONSOLIDATED CHANNEL ▼▼▼
const rtSystemUpdatesChannel = supabase
  .channel('rt-system-updates')
  .on('postgres_changes', { 
    event: 'INSERT', 
    schema: 'public', 
    table: 'students' 
  }, ({ new: row }) => {
    scheduleStudentUpdate(row);  // Batch update (150ms debounce)
  })
  .on('postgres_changes', { 
    event: 'UPDATE',              // ◀◀◀ THIS LISTENS TO APPROVAL CHANGES
    schema: 'public', 
    table: 'students' 
  }, ({ new: row }) => {
    scheduleStudentUpdate(row);   // Batches with others
  })
  .on('postgres_changes', { 
    event: 'DELETE', 
    schema: 'public', 
    table: 'students' 
  }, ({ old: row }) => {
    setStudents(prev => prev.filter(s => s.id !== row.id));
  })
  // ... also listens to validators, signatories, admin_users ...
  .subscribe();
```

**How It Works:**
1. **Channel Name:** `rt-system-updates`
2. **Event Type:** `UPDATE` on `students` table
3. **Debouncing:** Updates batched with 150ms window via `scheduleStudentUpdate()`
4. **Batching Code:** Lines 469-489 in AppContext.jsx

```jsx
const scheduleStudentUpdate = (studentData) => {
  studentUpdateBatch.current.set(studentData.id, studentData);
  
  // Auto-sync currentUser if this student is logged in
  const cu = currentUserRef.current;
  if (cu?.id === studentData.id && cu?.roleType === 'Student') {
    setCurrentUser(prev => prev ? { ...prev, ...studentData } : null);
  }
  
  if (studentUpdateTimeout.current) clearTimeout(studentUpdateTimeout.current);
  
  // Batch multiple updates within 150ms window
  studentUpdateTimeout.current = setTimeout(() => {
    flushStudentUpdates();
  }, 150);
};
```

### 1.4 What Triggers UI Update for Other Users

**Trigger Sequence:**

```
1️⃣  Signatory enters secret key and clicks "Approve"
    └─ toggleClearance() called

2️⃣  Frontend calls RPC: verify_and_sign_clearance()
    └─ Network request to Supabase

3️⃣  Database executes RPC:
    ├─ Validates secret key on server
    ├─ Updates students.office_clearances
    ├─ Inserts audit log
    └─ Returns { success: true, key: "Department Treasurer", ... }

4️⃣  RPC Response arrives:
    ├─ Local component updates: setStudents() ✅ (THIS TAB SHOWS CHANGE IMMEDIATELY)
    └─ Returns to frontend

5️⃣  🔥 Database fires TRIGGER (Postgres):
    └─ Emits NOTIFY event to ALL listeners

6️⃣  Supabase Realtime receives NOTIFY:
    ├─ Broadcasts 'postgres_changes' event
    ├─ Event contains NEW student record
    └─ Sends to ALL connected clients

7️⃣  OTHER USERS' AppContext receives UPDATE event:
    ├─ Calls scheduleStudentUpdate(newStudentRecord)
    ├─ Adds to batch map
    ├─ Waits 150ms for more updates
    └─ Calls flushStudentUpdates()

8️⃣  State updates on OTHER USERS' tabs:
    ├─ setStudents() re-renders with new data
    └─ UI shows "Cleared" status ✅

Result: ⚡ Real-time sync across ALL connected users
```

**TWO Sources of Truth:**
1. **Immediate:** RPC return → local state → UI update (this tab only)
2. **Broadcast:** Realtime listener → batched state update → UI update (other tabs)

---

## Part 2: REQUIREMENT POSTING

### 2.1 How Requirements Are Posted

**File:** [src/pages/admin/RequirementsPage.jsx](src/pages/admin/RequirementsPage.jsx#L40-L67)

```jsx
const handleSave = async () => {
  const newReq = {
    author: currentUser?.email || "super-admin",
    office: assignedOffice,
    title: autoTitle,
    description: formData.description,
    mandatory: formData.mandatory,
    dept_code: currentUser?.dept_code || null
  };
  
  // ▶▶▶ DIRECT INSERT (No RPC, No authorization layer) ◀◀◀
  const { data, error } = await supabase.from('requirements').insert([newReq]).select();
  
  if (error) return showToast("DB Error: " + error.message, "error");

  // ▶▶▶ UPDATE LOCAL STATE IMMEDIATELY ◀◀◀
  if (data) setRequirements([...requirements, ...data]);
  
  // ▶▶▶ TRIGGER GLOBAL SYNC (DOES NOTHING) ◀◀◀
  triggerGlobalSync();  // ⚠️ Empty no-op function (line 595 in AppContext)
  
  showToast("New requirement globally published!");
  logAction(currentUser, 'Added Requirement', `Published: "${formData.title}" for ${assignedOffice}`);
  setShowModal(false);
};
```

**Key Points:**
1. **NO RPC function:** Direct INSERT to requirements table
2. **NO authorization layer:** Any authenticated user with insert permission proceeds
3. **NO server-side validation beyond what Supabase RLS provides**
4. **Local state updated:** `setRequirements([...requirements, ...data])` immediately
5. **Empty sync function:** `triggerGlobalSync()` is a **no-op placeholder**

### 2.2 What Supabase Table is Involved

**Table:** `requirements`

**Fields:**
```json
{
  "id": "uuid",
  "author": "admin@portal.com",
  "office": "Department Treasurer",
  "title": "Clear All Holds",
  "description": "Ensure all financial obligations are cleared",
  "mandatory": true,
  "dept_code": "CSD",
  "created_at": "2025-06-02T10:30:00Z",
  "updated_at": "2025-06-02T10:30:00Z"
}
```

### 2.3 Real-Time Listeners for Requirement Changes

**File:** [src/context/AppContext.jsx](src/context/AppContext.jsx#L535-L541)

```jsx
// ▼▼▼ SAME CONSOLIDATED CHANNEL ▼▼▼
const rtSystemUpdatesChannel = supabase
  .channel('rt-system-updates')
  // ... all student/validator/signatory listeners ...
  
  // ◀◀◀ REQUIREMENTS LISTENERS ◀◀◀
  .on('postgres_changes', { 
    event: 'INSERT',              // New requirement posted
    schema: 'public', 
    table: 'requirements' 
  }, ({ new: row }) => {
    setRequirements(prev => 
      prev.find(r => r.id === row.id) ? prev : [...prev, row]
    );
  })
  .on('postgres_changes', { 
    event: 'UPDATE',              // Requirement edited
    schema: 'public', 
    table: 'requirements' 
  }, ({ new: row }) => {
    setRequirements(prev => 
      prev.map(r => r.id === row.id ? row : r)
    );
  })
  .on('postgres_changes', { 
    event: 'DELETE',              // Requirement deleted
    schema: 'public', 
    table: 'requirements' 
  }, ({ old: row }) => {
    setRequirements(prev => 
      prev.filter(r => r.id !== row.id)
    );
  })
  .subscribe();
```

**How It Works:**
1. **Channel Name:** `rt-system-updates` (SAME as student updates)
2. **Event Types:** INSERT, UPDATE, DELETE
3. **NO debouncing:** Unlike students, requirements updates go straight to state
4. **Direct state update:** Not batched with others

### 2.4 What Triggers UI Update for Other Users (In Theory)

**Expected Trigger Sequence:**

```
1️⃣  Admin fills form and clicks "Save Requirement"
    └─ handleSave() called

2️⃣  Frontend calls INSERT:
    └─ supabase.from('requirements').insert([newReq]).select()

3️⃣  Database receives INSERT:
    ├─ Row created in requirements table
    ├─ Returns new row with ID and timestamps
    └─ Fires Postgres TRIGGER (if configured)

4️⃣  🔥 Supabase Realtime receives change:
    ├─ Emits 'postgres_changes' event with full row
    ├─ Targets ALL subscribers to 'rt-system-updates' channel
    └─ Broadcasts to connected clients

5️⃣  OTHER USERS' AppContext receives INSERT event:
    ├─ Runs listener callback
    ├─ Calls setRequirements(prev => [...prev, row])
    └─ Re-renders all components using requirements

6️⃣  State updates on OTHER USERS' tabs:
    ├─ requirements array now includes new requirement
    ├─ StudentDashboard filters it by office
    ├─ RequirementsPage displays it
    └─ UI shows new requirement ✅

Result: 📡 Real-time sync SHOULD work across all tabs
```

---

## Part 3: KEY DIFFERENCES

### 3.1 Different Channels? 

**NO** — Both use the **same channel:**
- ✅ Approvals: `rt-system-updates` (students UPDATE)
- ✅ Requirements: `rt-system-updates` (requirements INSERT/UPDATE/DELETE)

Both are on **`rt-system-updates`** channel set up once at app init.

### 3.2 Different Event Types?

**NO** — Both use standard Postgres change events:
- ✅ Approvals: `UPDATE` on `students`
- ✅ Requirements: `INSERT`, `UPDATE`, `DELETE` on `requirements`

Both use the standard `.on('postgres_changes', ...)` syntax.

### 3.3 Different Subscription Mechanisms?

**Technically NO, but effectively YES:**

| Aspect | Approvals | Requirements |
|--------|-----------|--------------|
| **Subscription** | Via `rtSystemUpdatesChannel` | Via `rtSystemUpdatesChannel` |
| **Channel** | `rt-system-updates` | `rt-system-updates` |
| **Listener Setup** | Lines 500-513 | Lines 535-541 |
| **State Update Function** | `scheduleStudentUpdate()` (batched) | Direct `setRequirements()` |
| **Debouncing** | ✅ 150ms batch window | ❌ None |
| **Double Confirmation** | ✅ RPC + Listener | ❌ Listener only |

### 3.4 Different Context Listeners?

**Both use the SAME AppContext listener:**

```jsx
// ▼▼▼ ONE CHANNEL, MULTIPLE .on() HANDLERS ▼▼▼
const rtSystemUpdatesChannel = supabase
  .channel('rt-system-updates')
  
  // Students listeners
  .on('postgres_changes', { event: 'UPDATE', table: 'students' }, ...)
  
  // Validators listeners  
  .on('postgres_changes', { event: 'UPDATE', table: 'validators' }, ...)
  
  // Requirements listeners
  .on('postgres_changes', { event: 'INSERT', table: 'requirements' }, ...)
  
  .subscribe();  // ◀◀◀ ONE subscription handles ALL
```

---

## Part 4: WHY ONE WORKS AND THE OTHER REQUIRES REFRESH

### 4.1 The Working Model: Approvals

**Dual confirmation strategy:**

```
RPC EXECUTION        │  LISTENER CONFIRMATION
────────────────────┼────────────────────
                    │
User clicks Approve │
        │           │
        ▼           │
   RPC called       │
        │           │
        ▼           │
Database UPDATE     │
        │           │
        ▼           │
RPC Response        ▼  Postgres TRIGGER fires
        │           │
        ▼           │  ▼
Local setStudents() │  Realtime broadcast
        │           │
        ▼           │
UI Updates          │  ▼
IMMEDIATELY         │  scheduleStudentUpdate()
(this tab)          │
                    │  ▼
                    │  setStudents() 
                    │
                    ▼
                    UI Updates
                    (other tabs)
                    
⏱️ RESULT: <100ms   ⏱️ RESULT: <500ms
```

**Why it works:**
1. ✅ RPC provides immediate local feedback
2. ✅ Listener provides confirmation from other sources
3. ✅ Two separate update paths = redundancy
4. ✅ If listener fails, local state still updated
5. ✅ Students table is "hot" — frequently queried and refreshed on visibility change

### 4.2 The Problematic Model: Requirements

**Single confirmation strategy (listener only):**

```
INSERT EXECUTION    │  LISTENER CONFIRMATION
────────────────────┼────────────────────
                    │
Admin fills form    │
        │           │
        ▼           │
INSERT called       │
        │           │
        ▼           │
Database INSERT     │
        │           │
        ▼           │
Response {data}     │
        │           │
        ▼           │  Postgres TRIGGER fires
Local setRequirements() │
        │           │
        ▼           │  ▼
UI Updates          │  Realtime broadcast
IMMEDIATELY         │
(this tab)          │  ▼
                    │  setRequirements()
                    │
                    ▼
                    UI Updates
                    (other tabs)

⏱️ RESULT: <100ms   ⏱️ RESULT: <500ms
```

**Why it might fail:**
1. ⚠️ No RPC layer = no server-side confirmation
2. ⚠️ Listener is the ONLY real-time confirmation for other users
3. ❌ If listener fails, NO fallback
4. ❌ If RLS blocks requirement visibility, listener never fires
5. ❌ No polling fallback (unlike students)
6. ❌ `triggerGlobalSync()` is empty — no manual resync option

### 4.3 Network Vulnerability Analysis

**Scenario: Listener subscription fails for requirements**

```
┌─ Admin's Tab ──────────────────────────────────────┐
│ 1. INSERT requirement                              │
│ 2. Local state updates immediately ✅              │
│ 3. UI shows new requirement                        │
│ 4. Admin sees it (think it's saved globally)       │
└────────────────────────────────────────────────────┘

┌─ Student's Tab ────────────────────────────────────┐
│ 1. Waiting for Realtime UPDATE event...            │
│ 2. Event arrives from rtSystemUpdatesChannel       │
│ 3. But ONLY if:                                    │
│    ├─ Subscription is active ⚠️                    │
│    ├─ Realtime is enabled ⚠️                       │
│    ├─ RLS allows reading ⚠️                        │
│    └─ Network is stable ⚠️                         │
│ 4. If ANY fail: ❌ NO UPDATE                       │
│ 5. Student must manually refresh to see it         │
└────────────────────────────────────────────────────┘
```

**For Approvals:**
```
┌─ Signatory's Tab ──────────────────────────────────┐
│ 1. RPC called (verify_and_sign_clearance)          │
│ 2. Server confirms ✅                              │
│ 3. Response has data ✅                            │
│ 4. Local state updates from RPC response           │
│ 5. UI updates IMMEDIATELY ✅                       │
│    (does NOT depend on Realtime)                   │
└────────────────────────────────────────────────────┘

┌─ Other Signatories' Tabs ──────────────────────────┐
│ 1. Realtime sends UPDATE event                     │
│ 2. scheduleStudentUpdate() batches it              │
│ 3. setStudents() updates state                     │
│ 4. UI reflects change                              │
│ 5. FALLBACK: Even if Realtime fails, this tab      │
│    already has the data from RPC response          │
└────────────────────────────────────────────────────┘
```

---

## Part 5: ROOT CAUSE ANALYSIS

### 5.1 Why Requirements Need Manual Refresh

| Issue | Impact |
|-------|--------|
| **No RPC Authorization Layer** | No server-side confirmation path; frontend can't verify success |
| **Single Listener Dependency** | If `rt-system-updates` subscription breaks, NO fallback |
| **No Polling Fallback** | Unlike students (page visibility check), requirements have NO refresh mechanism |
| **Empty `triggerGlobalSync()`** | Suggests this was planned but never implemented |
| **Possible RLS Issues** | Students table might have RLS preventing certain roles from seeing requirements |
| **Network Sensitivity** | Any Realtime disconnection = no update for other users |
| **No Error Handling** | `.subscribe()` has no error callback to log subscription failures |

### 5.2 Why Approvals Always Work

| Feature | Benefit |
|---------|---------|
| **RPC Layer** | Server-side authority + immediate response |
| **Dual Confirmation** | RPC response AND Realtime listener |
| **Students Table Hot** | Very frequently accessed; has visibility-based polling fallback |
| **Batched Updates** | 150ms window reduces race conditions |
| **Redundant Paths** | Even if Realtime fails, RPC response ensures update |
| **Structured Data** | `office_clearances` is JSONB; format is known |

---

## Part 6: PROOF IN CODE

### Evidence 1: `triggerGlobalSync()` is Empty

**File:** [src/context/AppContext.jsx](src/context/AppContext.jsx#L595-L596)

```jsx
// triggerGlobalSync kept for backward compatibility — no longer the primary mechanism
const triggerGlobalSync = () => {};  // ◀◀◀ NO-OP
```

**Called but does nothing:**
- [RequirementsPage.jsx](src/pages/admin/RequirementsPage.jsx#L53): `triggerGlobalSync();`
- [RequirementsPage.jsx](src/pages/admin/RequirementsPage.jsx#L67): `triggerGlobalSync();`
- [RequirementsPage.jsx](src/pages/admin/RequirementsPage.jsx#L77): `triggerGlobalSync();`

### Evidence 2: RPC vs Direct Insert

**Approvals (RPC):**
```jsx
const { data, error } = await supabase.rpc('verify_and_sign_clearance', {
  p_signatory_email: currentUser?.email,
  p_student_id: student.id,
  p_entered_key: enteredKey,
  p_office_name: office,
  p_action: newStatus
});
```

**Requirements (Direct):**
```jsx
const { data, error } = await supabase.from('requirements').insert([newReq]).select();
```

### Evidence 3: Batching vs Non-Batching

**Approvals (Batched):**
```jsx
scheduleStudentUpdate(row);  // Lines 500-513
// Batching code at lines 469-489:
studentUpdateTimeout.current = setTimeout(() => {
  flushStudentUpdates();
}, 150);  // ◀◀◀ 150ms batch window
```

**Requirements (Not Batched):**
```jsx
setRequirements(prev => prev.find(r => r.id === row.id) ? prev : [...prev, row]);
// No setTimeout, no batching — immediate state update
```

### Evidence 4: No Error Handling on Subscription

**File:** [src/context/AppContext.jsx](src/context/AppContext.jsx#L570-572)

```jsx
.subscribe();  // ◀◀◀ No error callback, no fallback
```

Should have:
```jsx
.subscribe((status) => {
  if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
    console.error('Subscription failed:', status);
    // Implement polling fallback
  }
});
```

---

## Part 7: RECOMMENDATIONS

### 7.1 Short-Term Fix: Enable Manual Sync

Implement `triggerGlobalSync()`:

```jsx
const triggerGlobalSync = async () => {
  try {
    // Refresh all context data from database
    const [studentsRes, reqRes] = await Promise.all([
      supabase.from('students').select('*'),
      supabase.from('requirements').select('*')
    ]);
    
    if (studentsRes.data) setStudents(studentsRes.data);
    if (reqRes.data) setRequirements(reqRes.data);
  } catch (error) {
    console.error('Global sync failed:', error);
  }
};
```

Then in RequirementsPage after posting:
```jsx
showToast("New requirement posted!");
await new Promise(r => setTimeout(r, 500));  // Wait for Realtime
triggerGlobalSync();  // Fallback refresh
```

### 7.2 Medium-Term Fix: RPC for Requirements

Create an RPC function for requirement operations:

```sql
CREATE FUNCTION post_requirement(
  p_author_email TEXT,
  p_office TEXT,
  p_title TEXT,
  p_description TEXT,
  p_mandatory BOOLEAN,
  p_dept_code TEXT
) RETURNS TABLE(success BOOLEAN, data requirements) AS $$
BEGIN
  -- Insert with full validation
  -- Return confirmation
  -- Log action
END;
$$ LANGUAGE plpgsql;
```

Then use it in RequirementsPage:
```jsx
const { data, error } = await supabase.rpc('post_requirement', {
  p_author_email: currentUser?.email,
  p_office: assignedOffice,
  p_title: autoTitle,
  p_description: formData.description,
  p_mandatory: formData.mandatory,
  p_dept_code: currentUser?.dept_code
});
```

### 7.3 Long-Term Fix: Implement Polling Fallback

Add visibility-based polling for requirements (like students):

```jsx
useEffect(() => {
  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      // Refresh requirements when tab becomes visible
      supabase.from('requirements').select('*').then(({ data }) => {
        if (data) setRequirements(data);
      });
    }
  };
  
  document.addEventListener('visibilitychange', handleVisibilityChange);
  return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
}, []);
```

### 7.4 Debug Steps

1. **Check Realtime subscription status:**
   ```jsx
   supabase.getChannels()[0]._subscription  // Check 'rt-system-updates'
   ```

2. **Monitor Realtime events:**
   ```jsx
   .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'requirements' }, (payload) => {
     console.log('📡 Requirement INSERT received:', payload);
   })
   ```

3. **Check RLS policies:**
   - Does student role have SELECT permission on requirements table?
   - Are dept_code filters blocking access?

4. **Verify network:**
   - Browser DevTools → Network → Filter "WebSocket"
   - Should see active connection to Supabase Realtime

---

## Summary Table

| Component | Approvals | Requirements | Why Different |
|-----------|-----------|--------------|----------------|
| **Submission Method** | RPC function | Direct INSERT | Approvals need authorization |
| **Table Modified** | `students` | `requirements` | Different data models |
| **Realtime Channel** | `rt-system-updates` | `rt-system-updates` | Consolidated but independent listeners |
| **Event Type** | UPDATE | INSERT/UPDATE/DELETE | Different operations |
| **Local State** | Immediate (from RPC) | Immediate (from INSERT response) | Both fast locally |
| **Broadcast Path** | Via Realtime listener | Via Realtime listener | Same mechanism |
| **Other Users See** | Instantly via listener | Instantly via listener | Should be identical |
| **Fallback Mechanism** | ✅ RPC response | ❌ None | RPC provides redundancy |
| **Polling Fallback** | ✅ Page visibility | ❌ None | Students only |
| **Actual Behavior** | Works in real-time | Requires refresh | Network/subscription issue |

---

**Generated:** June 2, 2026 | **Analysis Scope:** AppContext.jsx, SignatoryStudentsPage.jsx, RequirementsPage.jsx, ValidatorStudentsPage.jsx
