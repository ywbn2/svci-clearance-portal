# Clearance Dependencies - Developer Reference

## File Structure

### New Files Created
```
src/
├── utils/
│   └── dependencyHelpers.js          # Core dependency logic functions
├── pages/admin/
│   └── DependencyManagementPage.jsx  # Super Admin UI for managing dependencies
└── icons.jsx                          # Updated with LockIcon and ArrowRightIcon

Root/
├── DATABASE_SETUP_DEPENDENCIES.md     # Database schema documentation
├── CLEARANCE_DEPENDENCIES_GUIDE.md    # User guide for admins
└── CLEARANCE_DEPENDENCIES_DEV_REF.md  # This file
```

### Modified Files
```
src/
├── App.jsx                           # Added route for /dependencies
├── icons.jsx                         # Added LockIcon, ArrowRightIcon
├── components/Navigation.jsx         # Added menu item for Super Admin
├── context/AppContext.jsx            # Already had officeDependencies state
└── pages/signatory/
    └── SignatoryStudentsPage.jsx     # Added dependency checks and UI
```

## Core Functions Reference

### dependencyHelpers.js

#### `checkOfficeLocked(office, dependencies, students, studentId)`
**Purpose:** Check if an office is locked for a specific student

**Parameters:**
- `office` (string): Office name to check
- `dependencies` (object): The officeDependencies config
- `students` (array): All student records
- `studentId` (string): Specific student ID to check

**Returns:** 
```javascript
{
  isLocked: boolean,
  reason: string,           // e.g., "Waiting for: SSG Finance Officer"
  requiredOffices: string[] // Array of uncleared required offices
}
```

**Example:**
```javascript
const { isLocked, reason } = checkOfficeLocked(
  'SAO',
  { SAO: ['SSG President', 'SSG Treasurer'] },
  students,
  'STUD001'
);

if (isLocked) {
  showToast(`Office locked: ${reason}`, 'error');
}
```

---

#### `getDownstreamDependencies(office, dependencies)`
**Purpose:** Find all offices that depend on this office

**Parameters:**
- `office` (string): Office to check
- `dependencies` (object): The officeDependencies config

**Returns:** `string[]` - Array of offices that depend on the given office

**Example:**
```javascript
const downstream = getDownstreamDependencies('SSG President', dependencies);
// Returns: ['Department Governor', 'College Dean']
```

---

#### `getDependencyChain(office, dependencies, depth = 0)`
**Purpose:** Get the full recursive dependency chain

**Parameters:**
- `office` (string): Starting office
- `dependencies` (object): The officeDependencies config
- `depth` (number): Current recursion depth (max 10 to prevent infinite loops)

**Returns:** `string[]` - All offices in the dependency chain

**Example:**
```javascript
const chain = getDependencyChain('College Dean', dependencies);
// Returns: ['Department Dean', 'SAO', 'SSG President', 'Department Treasurer', ...]
```

---

#### `validateDependencies(dependencies, validOffices)`
**Purpose:** Validate dependency configuration for errors

**Parameters:**
- `dependencies` (object): The office dependencies config
- `validOffices` (string[]): Array of all valid office names

**Returns:**
```javascript
{
  isValid: boolean,
  errors: string[]  // Array of error messages
}
```

**Errors Detected:**
- Invalid office references
- Non-array dependency values
- Circular dependencies
- Self-referential dependencies

**Example:**
```javascript
const validation = validateDependencies(dependencies, offices);
if (!validation.isValid) {
  validation.errors.forEach(err => console.error(err));
  // Output: Circular dependency detected involving 'SAO'
}
```

---

#### `suggestSigningOrder(offices, dependencies)`
**Purpose:** Generate optimal signing order using topological sort

**Parameters:**
- `offices` (string[]): All office names
- `dependencies` (object): The officeDependencies config

**Returns:** `string[]` - Offices in suggested signing order

**Example:**
```javascript
const order = suggestSigningOrder(
  ['SAO', 'SSG President', 'Department Dean'],
  { SAO: ['SSG President'], 'Department Dean': ['SAO'] }
);
// Returns: ['SSG President', 'SAO', 'Department Dean']
```

---

#### `getDependencySummary(student, dependencies, offices)`
**Purpose:** Get complete dependency status for a student

**Parameters:**
- `student` (object): Student record
- `dependencies` (object): The officeDependencies config
- `offices` (string[]): All office names

**Returns:**
```javascript
{
  [officeName]: {
    isLocked: boolean,
    totalRequired: number,
    clearedRequired: number,
    pendingRequired: number,
    requiredOffices: string[]
  }
}
```

---

## Integration Points

### AppContext (src/context/AppContext.jsx)

**State:**
```javascript
const [officeDependencies, setOfficeDependencies] = useState({});
```

**Helpers (already implemented):**
```javascript
const isOfficeLocked = (office, clearances = {}) => {
  if (!officeDependencies || !officeDependencies[office]) return false;
  const deps = officeDependencies[office];
  if (!Array.isArray(deps) || deps.length === 0) return false;
  return deps.some(dep => clearances[dep] !== 'Cleared');
};

const getOfficeDependencyList = (office) => {
  if (!officeDependencies || !officeDependencies[office]) return [];
  return officeDependencies[office] || [];
};
```

**Provided in context value:**
```javascript
{
  officeDependencies,
  setOfficeDependencies,
  isOfficeLocked,
  getOfficeDependencyList,
  // ... other context values
}
```

---

### SignatoryStudentsPage (src/pages/signatory/SignatoryStudentsPage.jsx)

**Key modifications:**

1. **Import dependency helpers:**
```javascript
import { checkOfficeLocked } from '../../utils/dependencyHelpers';
```

2. **Add to context:**
```javascript
const { 
  // ... existing
  officeDependencies 
} = useContext(AppContext);
```

3. **Check in toggleClearance:**
```javascript
const lockStatus = checkOfficeLocked(office, officeDependencies, students, student.id);
if (lockStatus.isLocked) {
  showToast(`⚠️ This office is locked. ${lockStatus.reason}`, 'error');
  return;
}
```

4. **Render lock status:**
```javascript
{lockStatus.isLocked && (
  <span className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-100 text-slate-600">
    <LockIcon className="w-4 h-4" /> Office Locked
  </span>
)}
```

---

## Database Schema

### app_settings Table

**Column:** `office_dependencies` (JSONB)

**Default:** `{}`

**Example data:**
```json
{
  "SAO": [
    "SSG Finance Officer",
    "SSG President"
  ],
  "Department Governor": [
    "Department Treasurer",
    "SSG Treasurer"
  ],
  "College Dean": [
    "Department Dean",
    "SAO"
  ]
}
```

**Update migration:**
```sql
ALTER TABLE app_settings
ADD COLUMN office_dependencies JSONB DEFAULT '{}';

UPDATE app_settings 
SET office_dependencies = '{}'
WHERE id = 1;
```

---

## Data Flow Diagram

```
┌─────────────────────────────────────────────────────┐
│         Supabase app_settings Table                 │
│    (office_dependencies JSONB column)               │
└────────────────┬────────────────────────────────────┘
                 │
                 │ Real-time sync
                 │
┌────────────────▼─────────────────────────────────────┐
│    AppContext (officeDependencies state)            │
│  ├─ setOfficeDependencies()                         │
│  ├─ isOfficeLocked()                                │
│  └─ getOfficeDependencyList()                       │
└────────┬─────────────────────┬──────────────────────┘
         │                     │
   Used by:                    Used by:
         │                     │
    DependencyManagementPage  SignatoryStudentsPage
         │                     │
    ├─ View dependencies       ├─ Check if locked
    ├─ Create/edit rules       ├─ Show lock UI
    ├─ Validate config         ├─ Prevent signing
    ├─ Suggest order           └─ Show warnings
    └─ Update Supabase
```

---

## Testing Guide

### Unit Test Examples

```javascript
// Test: Office with no dependencies should not be locked
const result = checkOfficeLocked(
  'SAO',
  {}, // no dependencies
  [],
  'STUD001'
);
expect(result.isLocked).toBe(false);

// Test: Office with unmet dependency should be locked
const result = checkOfficeLocked(
  'SAO',
  { SAO: ['SSG President'] },
  [{
    id: 'STUD001',
    office_clearances: { 'SSG President': 'Pending' }
  }],
  'STUD001'
);
expect(result.isLocked).toBe(true);
expect(result.reason).toContain('SSG President');

// Test: Office with met dependency should not be locked
const result = checkOfficeLocked(
  'SAO',
  { SAO: ['SSG President'] },
  [{
    id: 'STUD001',
    office_clearances: { 'SSG President': 'Cleared' }
  }],
  'STUD001'
);
expect(result.isLocked).toBe(false);
```

---

## Performance Considerations

### Current Implementation
- **Sync checking:** Dependencies checked on every sign attempt
- **Complexity:** O(n) where n = number of dependencies per office
- **Real-time:** Uses Supabase subscriptions (standard PostgreSQL LISTEN/NOTIFY)

### Optimization Opportunities
For large-scale deployments:

1. **Memoization:**
```javascript
const memoizedLockStatus = useMemo(
  () => checkOfficeLocked(office, dependencies, students, studentId),
  [office, dependencies, students, studentId]
);
```

2. **Batch checks:**
```javascript
// Instead of checking each student individually
const dependencySummary = getDependencySummary(student, dependencies, offices);
```

3. **Index on app_settings id:**
```sql
CREATE INDEX idx_app_settings_id ON app_settings(id);
```

---

## API Endpoints (for Supabase)

### Reading dependencies
```javascript
const { data } = await supabase
  .from('app_settings')
  .select('office_dependencies')
  .eq('id', 1)
  .single();
```

### Updating dependencies
```javascript
const { error } = await supabase
  .from('app_settings')
  .update({ office_dependencies: newDependencies })
  .eq('id', 1);
```

---

## Debugging Tips

### Enable debug logging
```javascript
// In dependencyHelpers.js, add:
console.log('Checking lock for office:', office);
console.log('Dependencies:', dependencies);
console.log('Student clearances:', clearances);
console.log('Result:', result);
```

### Check real-time sync
```javascript
// In browser console:
console.log('Current dependencies:', officeDependencies);
// Should match database value
```

### Validate configuration
```javascript
// In DependencyManagementPage
const validation = validateDependencies(dependencies, offices);
if (!validation.isValid) {
  console.error('Validation errors:', validation.errors);
}
```

---

## Common Modifications

### Add email notification when office becomes available
In `SignatoryStudentsPage.jsx`, after dependencies check passes:
```javascript
if (wasLocked && !isLocked) {
  // Send notification to signatory
  await sendEmailNotification(signatory.email, {
    subject: `Your office is now available for signing`,
    message: `${office} is now unlocked for student ${student.name}`
  });
}
```

### Add dependency history/audit trail
Extend the audit_logs when dependencies change:
```javascript
await logAction(currentUser, 'DEPENDENCY_CHANGED', 
  `Updated ${office} dependencies to: ${JSON.stringify(deps)}`
);
```

### Implement conditional dependencies (beta)
```javascript
// Not yet implemented, but idea:
{
  "SAO": {
    required: ["SSG President"],
    conditional: [
      { if: "is_international_student", then: "Immigration Office" }
    ]
  }
}
```

---

## Version History

**v1.0.0** (Current)
- ✅ Basic dependency management
- ✅ Lock/unlock on demand
- ✅ Circular dependency detection
- ✅ Topological sort for signing order
- ✅ Real-time UI updates
- ✅ Super Admin management page

**Planned v2.0**
- ⏳ Conditional dependencies
- ⏳ Time-based dependencies
- ⏳ Alternative routes (any-of, all-of logic)
- ⏳ Dependency analytics dashboard
- ⏳ Export/import configurations
- ⏳ Bulk operations via CSV
