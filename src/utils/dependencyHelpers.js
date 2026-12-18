import { isOfficeClearedForStudent, isOfficeApplicableToStudent } from './helpers.js';

/**
 * Dependency Management Helpers
 * Utilities for managing office clearance dependencies and checking lock status
 */

/**
 * Check if an office is locked based on dependencies
 * @param {string} office - The office to check
 * @param {object} dependencies - The office dependencies config { office: [required_offices] }
 * @param {object} students - Array of students with their clearances
 * @param {string} studentId - The specific student ID to check
 * @param {string} deptCode - Optional student department code for dept-scoped keys
 * @returns {object} { isLocked: boolean, reason: string, requiredOffices: string[] }
 */
export const checkOfficeLocked = (office, dependencies, students, studentId, deptCode = '') => {
  if (!dependencies || !dependencies[office]) {
    return { isLocked: false, reason: '', requiredOffices: [] };
  }

  const requiredOffices = dependencies[office] || [];
  if (requiredOffices.length === 0) {
    return { isLocked: false, reason: '', requiredOffices: [] };
  }

  // Find the student
  const student = students.find(s => s.id === studentId);
  if (!student || !student.office_clearances) {
    return { 
      isLocked: true, 
      reason: `All required offices must be signed first: ${requiredOffices.join(', ')}`,
      requiredOffices 
    };
  }

  const effectiveDeptCode = deptCode || student.dept || '';

  // Filter to prerequisites applicable to this student (e.g., ROTC/CWTS only for 1st Year)
  const applicableRequired = requiredOffices.filter(req => isOfficeApplicableToStudent(req, student));

  // Check if all required offices are cleared (supporting dept-scoped keys)
  const unclearedRequired = applicableRequired.filter(
    req => !isOfficeClearedForStudent(student.office_clearances, req, effectiveDeptCode)
  );

  if (unclearedRequired.length > 0) {
    return {
      isLocked: true,
      reason: `Waiting for: ${unclearedRequired.join(', ')}`,
      requiredOffices: unclearedRequired
    };
  }

  return { isLocked: false, reason: '', requiredOffices: [] };
};

/**
 * Get all offices that depend on this office (reverse dependencies)
 * @param {string} office - The office to check
 * @param {object} dependencies - The office dependencies config
 * @returns {string[]} Array of offices that depend on this one
 */
export const getDownstreamDependencies = (office, dependencies) => {
  if (!dependencies) return [];
  
  return Object.keys(dependencies).filter(o => 
    dependencies[o]?.includes(office)
  );
};

/**
 * Get the full dependency chain for an office
 * @param {string} office - The office to check
 * @param {object} dependencies - The office dependencies config
 * @param {number} depth - Current recursion depth (for safety)
 * @returns {string[]} Array of all offices in the dependency chain
 */
export const getDependencyChain = (office, dependencies, depth = 0) => {
  if (!dependencies || !dependencies[office] || depth > 10) return [];
  
  const chain = [...(dependencies[office] || [])];
  const uniqueChain = [...new Set(chain)];
  
  return uniqueChain.flatMap(dep => [
    dep,
    ...getDependencyChain(dep, dependencies, depth + 1)
  ]).filter((v, i, a) => a.indexOf(v) === i); // Remove duplicates
};

/**
 * Validate dependency configuration (check for cycles, invalid offices)
 * @param {object} dependencies - The office dependencies config
 * @param {string[]} validOffices - Array of all valid office names
 * @returns {object} { isValid: boolean, errors: string[] }
 */
export const validateDependencies = (dependencies, validOffices) => {
  const errors = [];

  if (!dependencies || typeof dependencies !== 'object') {
    return { isValid: false, errors: ['Dependencies must be an object'] };
  }

  // Check for invalid office references
  Object.entries(dependencies).forEach(([office, deps]) => {
    if (!validOffices.includes(office)) {
      errors.push(`Office "${office}" is not in the valid offices list`);
    }
    
    if (!Array.isArray(deps)) {
      errors.push(`Dependencies for "${office}" must be an array`);
    } else {
      deps.forEach(dep => {
        if (!validOffices.includes(dep)) {
          errors.push(`Dependency "${dep}" for office "${office}" is not in the valid offices list`);
        }
      });
    }
  });

  // Check for circular dependencies
  const visited = new Set();
  const rec = new Set();

  const hasCycle = (office) => {
    visited.add(office);
    rec.add(office);

    try {
      const deps = dependencies[office];
      if (!Array.isArray(deps)) return false;
      for (const dep of deps) {
        if (!visited.has(dep)) {
          if (hasCycle(dep)) return true;
        } else if (rec.has(dep)) {
          return true;
        }
      }
      return false;
    } finally {
      rec.delete(office);
    }
  };

  Object.keys(dependencies).forEach(office => {
    if (!visited.has(office) && hasCycle(office)) {
      errors.push(`Circular dependency detected involving "${office}"`);
    }
  });

  return {
    isValid: errors.length === 0,
    errors
  };
};

/**
 * Get summary of dependency status for a student across all offices
 * @param {object} student - The student object
 * @param {object} dependencies - The office dependencies config
 * @param {string[]} offices - Array of all office names
 * @returns {object} { office: { isLocked, required, cleared } }
 */
export const getDependencySummary = (student, dependencies, offices, deptCode = '') => {
  const summary = {};
  const effectiveDeptCode = deptCode || student?.dept || '';

  offices.forEach(office => {
    const rawRequired = Array.isArray(dependencies?.[office]) ? dependencies[office] : [];
    const allRequired = rawRequired.filter(req => isOfficeApplicableToStudent(req, student));
    const { isLocked, requiredOffices: pendingOffices } = checkOfficeLocked(
      office,
      dependencies,
      [student],
      student.id,
      effectiveDeptCode
    );
    const clearedRequired = allRequired.filter(
      req => isOfficeClearedForStudent(student.office_clearances, req, effectiveDeptCode)
    ).length;

    summary[office] = {
      isLocked,
      totalRequired: allRequired.length,
      clearedRequired,
      pendingRequired: pendingOffices.length,
      requiredOffices: pendingOffices
    };
  });

  return summary;
};

/**
 * Suggest a valid signing order based on dependencies
 * @param {string[]} offices - Array of all offices
 * @param {object} dependencies - The office dependencies config
 * @returns {string[]} Array of offices in suggested order
 */
export const suggestSigningOrder = (offices, dependencies) => {
  const order = [];
  const visited = new Set();
  const visiting = new Set();

  const visit = (office) => {
    if (visited.has(office)) return;
    if (visiting.has(office)) return; // Cycle protection

    visiting.add(office);

    // Visit dependencies first
    const deps = dependencies?.[office] || [];
    deps.forEach(dep => {
      if (offices.includes(dep)) {
        visit(dep);
      }
    });

    visiting.delete(office);
    visited.add(office);
    order.push(office);
  };

  // Calculate how many offices depend on a given office
  const getDownstreamCount = (office) => {
    return offices.filter(o => (dependencies?.[o] || []).includes(office)).length;
  };

  // Pre-sort offices for a highly logical sequence
  const sortedOffices = [...offices].sort((a, b) => {
    const depsA = (dependencies?.[a] || []).length;
    const depsB = (dependencies?.[b] || []).length;
    
    // 1. Easiest first (fewer prerequisites)
    if (depsA !== depsB) return depsA - depsB;
    
    // 2. Highest impact first (most downstream dependencies unlock more paths)
    const downA = getDownstreamCount(a);
    const downB = getDownstreamCount(b);
    if (downA !== downB) return downB - downA; 
    
    // 3. Alphabetical tie-break
    return a.localeCompare(b);
  });

  sortedOffices.forEach(office => {
    if (!visited.has(office)) {
      visit(office);
    }
  });

  return order;
};

export default {
  checkOfficeLocked,
  getDownstreamDependencies,
  getDependencyChain,
  validateDependencies,
  getDependencySummary,
  suggestSigningOrder
};
