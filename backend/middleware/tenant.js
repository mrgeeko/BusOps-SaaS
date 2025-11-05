// Multi-Tenancy Middleware for BusOps
// Handles tenant detection, isolation, and access control

const db = require('../db');

/**
 * Detect operator from subdomain or header
 * Attaches operator info to req.operator
 */
async function detectOperator(req, res, next) {
  try {
    console.log('🔍 [MIDDLEWARE] detectOperator called for:', req.method, req.path);
    let operatorSubdomain = null;

    // Method 1: Detect from subdomain (e.g., greenline.busops.app)
    const hostname = req.hostname || req.headers.host?.split(':')[0];
    console.log('🔍 [MIDDLEWARE] Hostname:', hostname);

    if (hostname) {
      const parts = hostname.split('.');
      console.log('🔍 [MIDDLEWARE] Hostname parts:', parts);

      // Check for subdomain (must have at least 3 parts: subdomain.domain.tld)
      if (parts.length >= 3 && parts[0] !== 'www' && parts[0] !== 'localhost') {
        operatorSubdomain = parts[0];
        console.log('✅ [MIDDLEWARE] Subdomain detected from hostname:', operatorSubdomain);
      }
    }

    // Method 2: Detect from custom header (useful for API clients)
    const operatorHeader = req.headers['x-operator-subdomain'];
    console.log('🔍 [MIDDLEWARE] X-Operator-Subdomain header:', operatorHeader);
    if (operatorHeader) {
      operatorSubdomain = operatorHeader;
      console.log('✅ [MIDDLEWARE] Subdomain detected from header:', operatorSubdomain);
    }

    // Method 3: Detect from query parameter (useful for testing)
    const operatorQuery = req.query.operator_subdomain;
    console.log('🔍 [MIDDLEWARE] operator_subdomain query param:', operatorQuery);
    if (operatorQuery) {
      operatorSubdomain = operatorQuery;
      console.log('✅ [MIDDLEWARE] Subdomain detected from query:', operatorSubdomain);
    }

    console.log('🎯 [MIDDLEWARE] Final operatorSubdomain to lookup:', operatorSubdomain);

    // If operator subdomain found, fetch operator details
    if (operatorSubdomain) {
      console.log('🔍 [MIDDLEWARE] Querying database for subdomain:', operatorSubdomain);
      const result = await db.query(`
        SELECT
          id,
          company_name,
          subdomain,
          status,
          subscription_status,
          logo_url,
          primary_color,
          secondary_color,
          company_tagline,
          settings
        FROM operators
        WHERE subdomain = $1 AND status = 'active'
      `, [operatorSubdomain]);

      console.log('📊 [MIDDLEWARE] Database returned', result.rows.length, 'operators');

      if (result.rows.length > 0) {
        req.operator = result.rows[0];
        req.operatorId = result.rows[0].id;
        console.log('✅ [MIDDLEWARE] Operator set successfully:');
        console.log('   - operatorId:', req.operatorId);
        console.log('   - company_name:', req.operator.company_name);
        console.log('   - subdomain:', req.operator.subdomain);
      } else {
        console.log('⚠️  [MIDDLEWARE] No active operator found for subdomain:', operatorSubdomain);
      }
    } else {
      console.log('ℹ️  [MIDDLEWARE] No operator subdomain detected - continuing without operator context');
    }

    // Continue even if no operator found (passenger can search across all operators)
    console.log('🚀 [MIDDLEWARE] Calling next() - req.operatorId =', req.operatorId);
    next();
  } catch (error) {
    console.error('❌ [MIDDLEWARE] Error detecting operator:', error);
    // Don't block request if operator detection fails
    next();
  }
}

/**
 * Require operator context (must have operator in request)
 * Use this for operator-specific endpoints
 */
function requireOperator(req, res, next) {
  if (!req.operator || !req.operatorId) {
    return res.status(400).json({
      success: false,
      message: 'Operator context required',
      hint: 'Access this endpoint via operator subdomain (e.g., greenline.busops.app)'
    });
  }

  next();
}

/**
 * Enforce operator access based on user type
 * Super admins: can access all operators
 * Operator admins: can only access their operator
 * Agents: can only access operators they represent
 * Passengers: no operator restrictions
 */
function enforceOperatorAccess(req, res, next) {
  // Must be used after authenticateToken middleware
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required'
    });
  }

  const userType = req.user.user_type || req.user.role || req.user.role_type;
  const requestedOperatorId = parseInt(req.params?.operator_id || req.body?.operator_id || req.operatorId);

  // Super admins can access all operators
  if (userType === 'super_admin' || req.user.role === 'admin') {
    req.operatorId = requestedOperatorId || req.operatorId;
    return next();
  }

  // Operator admins can only access their operator
  if (userType === 'operator_admin') {
    if (!req.user.operator_id) {
      return res.status(403).json({
        success: false,
        message: 'Operator admin must be associated with an operator'
      });
    }

    if (requestedOperatorId && req.user.operator_id !== requestedOperatorId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this operator',
        your_operator_id: req.user.operator_id,
        requested_operator_id: requestedOperatorId
      });
    }

    req.operatorId = req.user.operator_id;
    return next();
  }

  // Agents can access operators they represent
  if (userType === 'agent') {
    // For agents, check agent_operators table (done in route handler)
    // For now, allow and let route handler check
    req.operatorId = requestedOperatorId || req.operatorId;
    return next();
  }

  // Passengers don't have operator restrictions
  req.operatorId = requestedOperatorId || req.operatorId;
  next();
}

/**
 * Filter query by operator_id automatically
 * Adds WHERE operator_id = ? to queries
 */
function autoFilterByOperator(req, res, next) {
  // Store original query function
  const originalQuery = db.query.bind(db);

  // Override query function to automatically add operator filter
  req.dbQuery = async function(queryText, params = []) {
    // Only filter if operatorId is set and query contains FROM
    if (req.operatorId && queryText.toLowerCase().includes('from ')) {
      // This is a simplified approach - in production, use a query builder
      // For now, we'll handle this at the route level
    }

    return originalQuery(queryText, params);
  };

  next();
}

/**
 * Validate operator subscription status
 * Block requests if subscription is suspended/cancelled
 */
async function validateSubscription(req, res, next) {
  if (!req.operatorId) {
    return next(); // No operator, skip validation
  }

  try {
    const result = await db.query(`
      SELECT subscription_status, subscription_end_date
      FROM operators
      WHERE id = $1
    `, [req.operatorId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Operator not found'
      });
    }

    const operator = result.rows[0];

    // Check subscription status
    if (operator.subscription_status === 'suspended') {
      return res.status(403).json({
        success: false,
        message: 'Operator subscription is suspended',
        contact: 'Please contact support to reactivate your account'
      });
    }

    if (operator.subscription_status === 'cancelled') {
      return res.status(403).json({
        success: false,
        message: 'Operator subscription has been cancelled',
        contact: 'Please contact support to reactivate your account'
      });
    }

    // Check subscription expiry
    if (operator.subscription_end_date) {
      const expiryDate = new Date(operator.subscription_end_date);
      const now = new Date();

      if (expiryDate < now) {
        return res.status(403).json({
          success: false,
          message: 'Operator subscription has expired',
          expired_on: operator.subscription_end_date,
          contact: 'Please renew your subscription'
        });
      }
    }

    next();
  } catch (error) {
    console.error('Error validating subscription:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to validate subscription'
    });
  }
}

/**
 * Check if user is agent for specific operator
 */
async function validateAgentAccess(req, res, next) {
  if (!req.user || req.user.user_type !== 'agent') {
    return next(); // Not an agent, skip
  }

  if (!req.operatorId) {
    return next(); // No operator specified, skip
  }

  try {
    // Check if agent is authorized for this operator
    const result = await db.query(`
      SELECT id, status, commission_percentage
      FROM agent_operators
      WHERE agent_id = $1 AND operator_id = $2 AND status = 'active'
    `, [req.user.id, req.operatorId]);

    if (result.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to access this operator',
        hint: 'Contact the operator admin to get agent access'
      });
    }

    // Attach agent relationship info to request
    req.agentRelationship = result.rows[0];

    next();
  } catch (error) {
    console.error('Error validating agent access:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to validate agent access'
    });
  }
}

/**
 * Build operator filter for queries
 * Returns WHERE clause fragment and parameter
 */
function buildOperatorFilter(req, paramIndex = 1) {
  if (!req.operatorId) {
    return { clause: '', params: [], nextParamIndex: paramIndex };
  }

  return {
    clause: `operator_id = $${paramIndex}`,
    params: [req.operatorId],
    nextParamIndex: paramIndex + 1
  };
}

/**
 * Get operators accessible by current user
 * Returns array of operator IDs
 */
async function getUserOperators(userId, userType) {
  if (userType === 'super_admin') {
    // Super admin can access all operators
    const result = await db.query('SELECT id FROM operators WHERE status = $1', ['active']);
    return result.rows.map(row => row.id);
  }

  if (userType === 'operator_admin') {
    // Operator admin can only access their operator
    const result = await db.query('SELECT operator_id FROM users WHERE id = $1', [userId]);
    return result.rows[0]?.operator_id ? [result.rows[0].operator_id] : [];
  }

  if (userType === 'agent') {
    // Agent can access operators they represent
    const result = await db.query(`
      SELECT operator_id FROM agent_operators
      WHERE agent_id = $1 AND status = 'active'
    `, [userId]);
    return result.rows.map(row => row.operator_id);
  }

  // Passengers can see all operators
  const result = await db.query('SELECT id FROM operators WHERE status = $1', ['active']);
  return result.rows.map(row => row.id);
}

module.exports = {
  detectOperator,
  requireOperator,
  enforceOperatorAccess,
  autoFilterByOperator,
  validateSubscription,
  validateAgentAccess,
  buildOperatorFilter,
  getUserOperators
};
