/**
 * Role-Based Access Control (RBAC) Middleware
 * Enforces role restrictions on protected endpoints
 * Supported roles: 'admin', 'teacher', 'student'
 */
const VALID_ROLES = ['admin', 'teacher', 'student'];

function authorizeRoles(...allowedRoles) {
  // Validate middleware configuration
  const invalidRoles = allowedRoles.filter((role) => !VALID_ROLES.includes(role));
  if (invalidRoles.length > 0) {
    throw new Error(
      `Invalid role configuration in authorizeRoles: [${invalidRoles.join(', ')}]. Supported: ${VALID_ROLES.join(', ')}`
    );
  }

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required before checking permissions.'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: `Access denied. Requires one of [${allowedRoles.join(', ')}] role(s). Your role is: '${req.user.role}'.`
      });
    }

    next();
  };
}

module.exports = {
  authorizeRoles,
  VALID_ROLES
};
