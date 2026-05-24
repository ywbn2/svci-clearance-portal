# Clearance Dependency Roadmap - User Guide

## Overview
The Clearance Dependency system allows you to define a "workflow roadmap" for student clearances. You can specify which offices must sign off first before other offices become available for signing.

**Example**: SAO cannot sign a student's clearance until all SSG offices have already signed.

---

## For Super Admins

### Accessing the Feature
1. Log in as a **Super Admin**
2. In the sidebar, look for **"Clearance Dependencies"** (shown with a lock icon 🔒)
3. Click to open the Dependency Management page

### Setting Up Dependencies

#### Step 1: Select an Office
- Click on any office from the left panel
- The office will be highlighted in blue
- The right panel will show its current dependencies (if any)

#### Step 2: Add Required Offices
1. Click **"Add Required Office"** button
2. A dropdown appears with available offices
3. Select an office that must be cleared first
4. Click **"Add"** to add it to the list

**Example:**
- If you select "SAO" and add "SSG Finance Officer"
- This means: SSG Finance Officer must be signed before SAO can be signed

#### Step 3: Remove Dependencies
1. Hover over a required office in the list
2. Click the **trash icon** on the right
3. Confirm removal

#### Step 4: Save Changes
- Click **"Save Dependencies"** button
- Changes sync immediately to all signatories

### Understanding the Interface

#### Recommended Signing Order
At the top, you'll see a card showing the **Recommended Signing Order** based on your dependencies.

**Example:**
```
SSG President → SSG Treasurer → Department Treasurer → Department Governor → Department Dean → College Dean
```

This tells you the optimal order signatories should follow.

#### Active Dependencies Table
Below the editor, you'll see a table of all currently active dependencies showing:
- **Office**: The office with a dependency
- **Depends On**: Which offices must be cleared first
- **Action**: Edit button to modify

#### Reset All
- Click **"Reset All Dependencies"** to remove all dependency rules at once
- This unlocks all offices immediately

### Validation & Error Prevention

The system automatically prevents:

1. **Self-referential dependencies**
   - ❌ You cannot make an office depend on itself
   - Error: "An office cannot depend on itself"

2. **Circular dependencies**
   - ❌ You cannot create A → B → C → A loops
   - Error: "Circular dependency detected involving X"

3. **Invalid offices**
   - ❌ You can only use existing offices
   - Error: "Office X is not in the valid offices list"

4. **Duplicate dependencies**
   - ❌ Same office can't be required twice for one office
   - Prevented by the UI dropdown

---

## For Signatories

### Understanding Locked Offices

When you log in to approve clearances, you might see:

#### 1. Blue Banner at Top
```
🔒 Office Workflow Status
This office requires the following to be cleared first: 
[SSG Finance Officer] [SSG President]
```

This tells you your office has dependencies.

#### 2. Lock Icon on Action Button
For individual students:
```
🔒 Office Locked
```

This means you cannot approve this student until their required offices are cleared.

#### 3. Helpful Message
Hover over the lock icon to see:
```
"Waiting for: SSG Finance Officer, SSG President"
```

### Workflow When Office is Locked

1. **Student record shows**: Pending clearances for SSG offices
2. **You see**: "Office Locked" button for SAO
3. **You wait**: Until SSG Finance Officer and SSG President sign
4. **Button changes**: Once dependencies met, button becomes active
5. **You can now**: Approve the student's clearance

### Example Scenario

```
Timeline:
├─ 09:00 AM - SSG President signs student ✓
├─ 09:30 AM - SSG Treasurer signs student ✓
├─ 10:00 AM - Department Treasurer signs student ✓
├─ 10:30 AM - Department Governor can now sign (was locked before)
├─ 11:00 AM - Department Governor signs student ✓
├─ 11:30 AM - Department Dean can now sign (was locked before)
└─ 12:00 PM - Department Dean signs student ✓
```

---

## Practical Examples

### Example 1: Simple Linear Workflow
**Setup:**
- Treasurer depends on: President
- Governor depends on: Treasurer
- Dean depends on: Governor

**Result:**
```
Student must get signed in this exact order:
1. President
2. Treasurer
3. Governor
4. Dean
```

### Example 2: Parallel Then Sequential
**Setup:**
- Governor depends on: Treasurer, SSG Treasurer
- Dean depends on: Governor, SSG President

**Result:**
```
Treasurer and SSG Treasurer can sign in any order
↓
Governor can now sign
↓
Dean needs Governor + SSG President signed
↓
Dean can sign
```

### Example 3: College-Level Clearance
**Setup:**
- College Dean depends on: SAO, Department Dean
- SAO depends on: SSG President, SSG Treasurer
- Department Dean depends on: Department Governor

**Result:**
```
SSG President → SAO can sign
SSG Treasurer ↗ 
Department Governor → Department Dean → College Dean can sign
```

---

## Common Scenarios

### Q: A student needs emergency clearance
**A:** 
1. Super Admin can remove/reset dependencies temporarily
2. Signatory can then approve
3. Super Admin can restore dependencies after

### Q: An office should always sign first
**A:** 
1. Make that office have no dependencies
2. Make all other relevant offices depend on it
3. Example: SSG offices have no dependencies, all department offices depend on at least one SSG office

### Q: I need to change the signing order
**A:**
1. Go to Clearance Dependencies
2. Edit or delete existing dependencies
3. Create new dependency rules
4. Changes apply immediately

### Q: What if a dependency is wrong?
**A:**
1. Super Admin can quickly fix it
2. You can delete individual dependencies by clicking the trash icon
3. Or reset all and start fresh

---

## Best Practices

### ✅ DO:
- Start simple with 2-3 levels of dependency
- Use dependencies to enforce real workflow requirements
- Regularly review if dependencies still make sense
- Test with a few students before full rollout
- Document your dependency structure for new admins

### ❌ DON'T:
- Create overly complex dependency chains (more than 5 levels rarely needed)
- Make every office dependent on every other office (defeats the purpose)
- Forget to remove dependencies when you stop using them
- Create circular dependencies (system will prevent this)
- Make it so no office can ever sign first (system will prevent this)

---

## Technical Details

### How It Works Behind the Scenes

1. **When Super Admin saves dependencies:**
   - Configuration is stored in database as JSON
   - All signatories receive real-time update via Supabase
   - UI automatically reflects changes

2. **When a signatory tries to sign:**
   - System checks if office has dependencies
   - Looks up student's clearance status
   - Compares: Are all required offices cleared?
   - If yes: Approve button works ✓
   - If no: Shows lock message ❌

3. **When a dependency office is signed:**
   - Student record updates
   - All locked offices automatically check if now unlocked
   - Signatories see lock icons disappear in real-time

### Data Storage Format

Dependencies are stored as a simple JSON object:
```json
{
  "Department Governor": ["Department Treasurer", "SSG Treasurer"],
  "SAO": ["SSG Finance Officer", "SSG President"],
  "College Dean": ["Department Dean", "SAO"]
}
```

- Keys = offices that have dependencies
- Values = arrays of required offices

---

## Troubleshooting

### Problem: Lock icon not disappearing after dependency is cleared
**Solution:**
- Refresh your browser page
- Verify the required office actually shows "Cleared" status
- Check office names match exactly (case-sensitive)

### Problem: Cannot add a dependency (button disabled)
**Solution:**
- Select an office first from the left panel
- Make sure you're not trying to add an office that's already required
- Verify the office exists in your office list

### Problem: "Circular dependency detected" error
**Solution:**
- You've accidentally created a loop
- Review your changes and try a different configuration
- If complex, reset and start simpler

### Problem: Some signatories see different lock status
**Solution:**
- Wait a moment for real-time sync
- Refresh the page
- Check that all users are connected (not offline)

---

## Dashboard Overview

The Clearance Dependencies page has three main areas:

```
┌─────────────────────────────────────────────────────┐
│  Recommended Signing Order                          │
│  [Office 1] → [Office 2] → [Office 3]              │
└─────────────────────────────────────────────────────┘

┌──────────────────┬──────────────────────────────────┐
│ All Offices      │ Dependency Editor               │
│                  │                                  │
│ [Office 1] ✓     │ Selected: Department Governor   │
│ [Office 2] 🔒    │                                  │
│ [Office 3]       │ Requires:                       │
│ [Office 4]       │ • Department Treasurer          │
│ [Office 5] ✓     │ • SSG Treasurer                 │
│                  │                                  │
│ [Office 6] 🔒    │ [Add Required Office ▼]         │
│                  │ [Save Dependencies]             │
└──────────────────┴──────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│ Active Dependencies Table                           │
│ Shows all offices with dependencies and Edit option│
└─────────────────────────────────────────────────────┘
```

---

## Support & Questions

- **Dashboard**: Check "Audit Logs" to see who changed dependencies
- **Rollback**: Super Admin can reset to previous state if needed
- **Export**: Each dependency change is logged with timestamp and user
