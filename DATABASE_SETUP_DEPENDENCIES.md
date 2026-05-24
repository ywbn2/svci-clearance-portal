# Clearance Dependency System - Database Setup

## Overview
The clearance dependency system allows Super Admins to define which offices must be cleared before other offices can be signed. This creates a workflow roadmap for student clearances.

## Database Changes Required

### 1. Update `app_settings` Table
If the `app_settings` table doesn't already have an `office_dependencies` column, run this:

```sql
-- Add office_dependencies column if it doesn't exist
ALTER TABLE app_settings
ADD COLUMN office_dependencies JSONB DEFAULT '{}';

-- Ensure the default row exists with office_dependencies
UPDATE app_settings 
SET office_dependencies = '{}'
WHERE id = 1 AND office_dependencies IS NULL;
```

### 2. Data Structure
The `office_dependencies` column stores dependencies as a JSON object where:
- **Key**: Office name (string)
- **Value**: Array of office names that must be cleared first (array of strings)

**Example:**
```json
{
  "SAO": ["SSG Finance Officer", "SSG President"],
  "Department Governor": ["Department Treasurer", "SSG Treasurer"],
  "College Dean": ["Department Dean", "Department Governor"]
}
```

### 3. Row Level Security (RLS) Policy (Optional but Recommended)
Ensure Super Admin-only access to dependency management:

```sql
-- If you have RLS enabled on app_settings
-- Make sure Super Admin role can update office_dependencies

-- Check existing policies and add if needed
CREATE POLICY "super_admin_can_update_dependencies" ON app_settings
FOR UPDATE USING (
  auth.jwt() ->> 'role' = 'Super Admin' OR 
  (SELECT role FROM admin_users WHERE email = auth.jwt() ->> 'email' LIMIT 1) = 'Super Admin'
)
WITH CHECK (
  auth.jwt() ->> 'role' = 'Super Admin' OR 
  (SELECT role FROM admin_users WHERE email = auth.jwt() ->> 'email' LIMIT 1) = 'Super Admin'
);
```

## Initial Setup Examples

### Example 1: Simple 2-Level Dependency
```json
{
  "SAO": ["SSG Finance Officer"],
  "Department Dean": ["SSG President"]
}
```

This means:
- SAO can only be signed after SSG Finance Officer is signed
- Department Dean can only be signed after SSG President is signed

### Example 2: Complex Dependency Chain
```json
{
  "SAO": ["SSG Finance Officer", "SSG President"],
  "Department Governor": ["Department Treasurer", "SSG Treasurer"],
  "Department Dean": ["Department Governor", "Department Treasurer"],
  "College Dean": ["Department Dean", "SAO"]
}
```

This creates a workflow where:
1. SSG President and SSG Finance Officer must sign first
2. Department Treasurer can sign anytime
3. Department Governor requires both Department Treasurer and SSG Treasurer
4. Department Dean requires both Department Governor and Department Treasurer
5. College Dean requires both Department Dean and SAO (which itself requires SSG roles)

## Features Enabled

### For Super Admins
- Navigate to **Clearance Dependencies** page (only visible to Super Admin role)
- Create, edit, and delete dependency rules
- View a recommended signing order based on dependencies
- Validate for circular dependencies (detected and prevented)
- See all active dependencies in a table view
- Reset all dependencies if needed

### For Signatories
- See a banner on their clearance page if their office has dependencies
- Cannot sign a student's clearance if dependencies aren't met
- Lock icon appears next to office status if locked
- Helpful message shows which offices need to be cleared first

### For Students (Indirectly)
- Students cannot see lock status (workflow is signatory-facing)
- Lock status is transparent to the clearance approval workflow

## Validation Rules

The system prevents:
1. **Self-referential dependencies**: An office cannot depend on itself
2. **Circular dependencies**: A → B → C → A is prevented
3. **Invalid office references**: Can only add existing offices as dependencies
4. **Duplicate dependencies**: Same office cannot appear twice for one office

## Usage Workflow

1. **Super Admin creates dependencies**:
   - Go to Clearance Dependencies page
   - Select an office from the list
   - Add required offices that must be cleared first
   - Save the configuration

2. **System enforces dependencies**:
   - When a signatory tries to approve a clearance
   - System checks if dependencies are met
   - If not met, shows lock icon and prevents signing
   - Once dependencies are cleared, the office unlocks automatically

3. **Real-time updates**:
   - Changes are pushed to all signatories in real-time via Supabase subscriptions
   - Dependency information updates when students are cleared

## Testing the Feature

### Test Case 1: Basic Lock
1. Create dependency: SAO depends on SSG Finance Officer
2. Log in as SAO signatory
3. Try to approve a student
4. Should see "Office Locked" message
5. Approve student as SSG Finance Officer
6. SAO should now be able to approve

### Test Case 2: Circular Dependency (Should Fail)
1. Try to set: A depends on B, B depends on C, C depends on A
2. Should see validation error: "Circular dependency detected"

### Test Case 3: Recommended Order
1. Set dependencies: A → B, B → C
2. View recommended order
3. Should show: C, B, A

## Troubleshooting

### Dependencies not loading
- Verify `app_settings` table has `office_dependencies` column
- Check that the default row (id=1) exists
- Refresh the page to sync real-time data

### Lock not releasing
- Verify all required offices are marked as "Cleared" for the student
- Check that office names match exactly (case-sensitive)
- Refresh page to sync real-time updates

### Cannot access Dependency Management page
- Verify user has `role = 'Super Admin'` in admin_users table
- Check that currentUser context is properly set
- Verify route `/dependencies` is configured in App.jsx

## API References

### Context Functions (AppContext)
- `officeDependencies`: Current dependency configuration
- `setOfficeDependencies`: Update dependencies (called by page)
- `isOfficeLocked(office, clearances)`: Check if office is locked

### Helper Functions (dependencyHelpers.js)
- `checkOfficeLocked()`: Check if specific office is locked for a student
- `getDownstreamDependencies()`: Find offices that depend on a given office
- `getDependencyChain()`: Get full dependency chain recursively
- `validateDependencies()`: Validate configuration for errors
- `getDependencySummary()`: Get full dependency status for a student
- `suggestSigningOrder()`: Topological sort of dependency graph

## Backup & Recovery

Before making significant dependency changes, backup current configuration:

```sql
-- Export current dependencies
SELECT office_dependencies FROM app_settings WHERE id = 1;

-- Restore if needed (replace with your backup)
UPDATE app_settings 
SET office_dependencies = '{...backup_json...}'
WHERE id = 1;
```

## Future Enhancements

Potential additions:
- Dependency analytics and completion tracking
- Visual dependency graph display
- Export/import dependency configurations
- Time-based dependencies (e.g., "can only sign after date X")
- Alternative routes (e.g., "either A or B must be cleared")
- Batch dependency rule uploads via CSV
