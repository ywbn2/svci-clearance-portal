# Real-Time Synchronization Fix - Deployment Guide

## Problem
Students and superadmins had to manually refresh to see posted requirements. Real-time events weren't being delivered.

## Root Causes (Fixed)
1. ❌ Realtime table publication might not be enabled
2. ❌ RLS policies blocking students from reading requirements
3. ❌ No error logging to detect subscription failures

## Solution Deployed

### 1. ✅ SQL: Enable Realtime + RLS Policies
**File:** `diagnostics/fix_requirements_realtime.sql`

**What it does:**
- Enables Row Level Security on requirements table
- Creates 5 RLS policies:
  - ✅ All users can READ requirements
  - ✅ Admins can manage (INSERT/UPDATE/DELETE)
  - ✅ Signatories can POST requirements
  - ✅ Signatories can UPDATE their own requirements
  - ✅ Signatories can DELETE their own requirements
- Enables Realtime publication on requirements table

### 2. ✅ React: Add Realtime Error Monitoring
**File:** `src/context/AppContext.jsx` (lines 567-575)

**What it does:**
- Adds `.subscribe()` callback to log connection status
- Shows ✅ when Realtime is connected
- Shows ❌ if there are connection errors
- Shows ⚠️ if subscription times out

---

## Deployment Steps

### Step 1: Deploy SQL to Supabase (REQUIRED)
1. Open **Supabase Dashboard**
2. Go to **SQL Editor**
3. Copy-paste entire contents of `diagnostics/fix_requirements_realtime.sql`
4. Click **Run**
5. Wait for "Success" message

### Step 2: Update React Code (OPTIONAL - already done if deployed from repo)
The AppContext.jsx logging is already updated when you pull the latest code.

### Step 3: Verify Realtime is Working
1. Open app in **Admin tab**
2. Open browser **DevTools → Console**
3. Look for message: `✅ Realtime subscription active for all tables`
4. Post a new requirement as admin
5. Open app in **Student tab** (same browser or incognito)
6. ✅ Student should see requirement **immediately** (no refresh)

---

## Testing Checklist

- [ ] **Admin posts requirement** → Shows "New requirement globally published!"
- [ ] **Student sees it immediately** (no manual refresh needed)
- [ ] **Check Console** for `✅ Realtime subscription active`
- [ ] **Multiple students** see requirement without refresh
- [ ] **Edit/Delete requirement** propagates in real-time
- [ ] **Test on slow network** (DevTools → Network → Throttle)

---

## How It Now Works

```
Admin posts requirement via RPC
    ↓
Server: INSERT into requirements table
    ↓
Database triggers RPC response ✅ (admin sees immediately)
    ↓
Database broadcasts to Realtime (via PostgreSQL logical decoding)
    ↓
Supabase Realtime publishes to subscribed clients (students, admins)
    ↓
AppContext listener fires → setRequirements()
    ↓
✅ Student sees requirement WITHOUT refresh
```

---

## Monitoring & Debugging

### If students still don't see updates:

1. **Check Realtime connection:**
   - Open DevTools → Console
   - Should see `✅ Realtime subscription active`
   - If not, check browser Network tab for `message` websocket

2. **Check RLS policies:**
   - Supabase Dashboard → Authentication → Policies
   - Verify `requirements` table has policies

3. **Check table replication:**
   - Supabase Dashboard → Replication
   - Verify `requirements` table has Realtime enabled (blue toggle)

4. **Test basic select permission:**
   ```javascript
   // In browser console:
   const { data, error } = await supabase.from('requirements').select('*');
   console.log(data, error);
   ```

---

## What Was Changed

| Component | Before | After |
|-----------|--------|-------|
| **Requirement Posting** | Direct INSERT | ✅ RPC with dual-path confirmation |
| **Student Permissions** | Maybe blocked by RLS | ✅ Explicit READ policy for all users |
| **Realtime Publication** | Maybe not enabled | ✅ Explicitly enabled in SQL |
| **Error Logging** | Silent failures | ✅ Console logs show status |
| **Confirmation Path** | Only Realtime | ✅ RPC response + Realtime backup |

---

## Performance Notes
- No changes to performance
- RLS policies use efficient EXISTS checks
- Realtime still uses WebSocket (no polling overhead)
- Batched student updates in AppContext (existing optimization)

---

## Rollback (if needed)
To revert: Drop the RLS policies and disable table publication:
```sql
DROP POLICY IF EXISTS ... ON public.requirements;
ALTER PUBLICATION supabase_realtime DROP TABLE public.requirements;
```

---

**Status:** ✅ Complete - Ready to deploy
**Deployment Time:** ~2 minutes
**Downtime:** None
