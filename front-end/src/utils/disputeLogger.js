/**
 * Dispute Logger Utility
 * Provides comprehensive logging for dispute system with:
 * - Unique log IDs for tracking
 * - Timestamps for each message
 * - Multiple log levels
 * - Persistence in localStorage
 * - Search and filter capabilities
 * - Export functionality
 */

const LOG_KEY = 'shopii_dispute_logs';
const MAX_LOGS = 1000; // Maximum number of logs to keep
const LOG_RETENTION_DAYS = 7; // Keep logs for 7 days

// Log levels
export const LOG_LEVELS = {
  DEBUG: 'DEBUG',
  INFO: 'INFO',
  WARN: 'WARN',
  ERROR: 'ERROR',
  SUCCESS: 'SUCCESS'
};

/**
 * Generate unique log ID
 */
const generateLogId = () => {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 9);
  return `LOG-${timestamp}-${random}`;
};

/**
 * Get current timestamp in ISO format
 */
const getTimestamp = () => {
  return new Date().toISOString();
};

/**
 * Create a log entry
 */
const createLogEntry = (level, message, context = {}) => {
  return {
    id: generateLogId(),
    timestamp: getTimestamp(),
    level,
    message,
    context,
    userAgent: navigator.userAgent,
    url: window.location.href
  };
};

/**
 * Get all logs from localStorage
 */
const getLogs = () => {
  try {
    const stored = localStorage.getItem(LOG_KEY);
    if (!stored) return [];
    
    const logs = JSON.parse(stored);
    
    // Clean up old logs
    const retentionTime = LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000;
    const now = Date.now();
    const filteredLogs = logs.filter(log => {
      const logTime = new Date(log.timestamp).getTime();
      return now - logTime < retentionTime;
    });
    
    // If logs were cleaned, save back
    if (filteredLogs.length !== logs.length) {
      localStorage.setItem(LOG_KEY, JSON.stringify(filteredLogs));
    }
    
    return filteredLogs;
  } catch (error) {
    console.error('Error reading logs:', error);
    return [];
  }
};

/**
 * Save logs to localStorage
 */
const saveLogs = (logs) => {
  try {
    // Keep only the latest MAX_LOGS entries
    const trimmedLogs = logs.slice(-MAX_LOGS);
    localStorage.setItem(LOG_KEY, JSON.stringify(trimmedLogs));
    return true;
  } catch (error) {
    console.error('Error saving logs:', error);
    return false;
  }
};

/**
 * Log a message
 */
const log = (level, message, context = {}) => {
  const entry = createLogEntry(level, message, context);
  const logs = getLogs();
  logs.push(entry);
  saveLogs(logs);
  
  // Also log to console for development
  const consoleMethod = level === LOG_LEVELS.ERROR ? 'error' : 
                       level === LOG_LEVELS.WARN ? 'warn' : 
                       'log';
  console[consoleMethod](`[${level}] [${entry.id}]`, message, context);
  
  return entry.id;
};

/**
 * Public logging functions
 */
export const disputeLogger = {
  debug: (message, context = {}) => log(LOG_LEVELS.DEBUG, message, context),
  info: (message, context = {}) => log(LOG_LEVELS.INFO, message, context),
  warn: (message, context = {}) => log(LOG_LEVELS.WARN, message, context),
  error: (message, context = {}) => log(LOG_LEVELS.ERROR, message, context),
  success: (message, context = {}) => log(LOG_LEVELS.SUCCESS, message, context),
};

/**
 * Get logs by ID
 */
export const getLogById = (logId) => {
  const logs = getLogs();
  return logs.find(log => log.id === logId) || null;
};

/**
 * Get logs by level
 */
export const getLogsByLevel = (level) => {
  const logs = getLogs();
  return logs.filter(log => log.level === level);
};

/**
 * Get logs by time range
 */
export const getLogsByTimeRange = (startTime, endTime) => {
  const logs = getLogs();
  return logs.filter(log => {
    const logTime = new Date(log.timestamp).getTime();
    return logTime >= startTime && logTime <= endTime;
  });
};

/**
 * Search logs by message or context
 */
export const searchLogs = (query) => {
  const logs = getLogs();
  const lowerQuery = query.toLowerCase();
  
  return logs.filter(log => {
    const messageMatch = log.message.toLowerCase().includes(lowerQuery);
    const contextMatch = JSON.stringify(log.context).toLowerCase().includes(lowerQuery);
    return messageMatch || contextMatch;
  });
};

/**
 * Get all logs (with optional filters)
 */
export const getAllLogs = (filters = {}) => {
  let logs = getLogs();
  
  // Apply level filter
  if (filters.level) {
    logs = logs.filter(log => log.level === filters.level);
  }
  
  // Apply time range filter
  if (filters.startTime || filters.endTime) {
    logs = logs.filter(log => {
      const logTime = new Date(log.timestamp).getTime();
      if (filters.startTime && logTime < filters.startTime) return false;
      if (filters.endTime && logTime > filters.endTime) return false;
      return true;
    });
  }
  
  // Apply search query
  if (filters.query) {
    const lowerQuery = filters.query.toLowerCase();
    logs = logs.filter(log => {
      const messageMatch = log.message.toLowerCase().includes(lowerQuery);
      const contextMatch = JSON.stringify(log.context).toLowerCase().includes(lowerQuery);
      return messageMatch || contextMatch;
    });
  }
  
  // Sort by timestamp (newest first)
  logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  
  return logs;
};

/**
 * Clear all logs
 */
export const clearAllLogs = () => {
  try {
    localStorage.removeItem(LOG_KEY);
    console.log('All dispute logs cleared');
    return true;
  } catch (error) {
    console.error('Error clearing logs:', error);
    return false;
  }
};

/**
 * Export logs as JSON
 */
export const exportLogsAsJSON = () => {
  const logs = getLogs();
  const dataStr = JSON.stringify(logs, null, 2);
  const dataBlob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(dataBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `dispute-logs-${Date.now()}.json`;
  link.click();
  URL.revokeObjectURL(url);
};

/**
 * Export logs as CSV
 */
export const exportLogsAsCSV = () => {
  const logs = getLogs();
  
  // CSV headers
  const headers = ['ID', 'Timestamp', 'Level', 'Message', 'Context', 'URL'];
  
  // Convert logs to CSV rows
  const rows = logs.map(log => [
    log.id,
    log.timestamp,
    log.level,
    log.message,
    JSON.stringify(log.context),
    log.url
  ]);
  
  // Combine headers and rows
  const csvContent = [
    headers.join(','),
    ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
  ].join('\n');
  
  // Create download
  const dataBlob = new Blob([csvContent], { type: 'text/csv' });
  const url = URL.createObjectURL(dataBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `dispute-logs-${Date.now()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

/**
 * Get log statistics
 */
export const getLogStats = () => {
  const logs = getLogs();
  
  const stats = {
    total: logs.length,
    byLevel: {},
    oldest: logs.length > 0 ? logs[0].timestamp : null,
    newest: logs.length > 0 ? logs[logs.length - 1].timestamp : null,
  };
  
  // Count by level
  Object.values(LOG_LEVELS).forEach(level => {
    stats.byLevel[level] = logs.filter(log => log.level === level).length;
  });
  
  return stats;
};

/**
 * Dispute-specific logging helpers
 */
export const disputeLog = {
  formOpened: (orderItemId) => {
    return disputeLogger.info('Dispute form opened', { orderItemId, action: 'FORM_OPENED' });
  },
  
  draftSaved: (orderItemId, description) => {
    return disputeLogger.debug('Draft saved', { 
      orderItemId, 
      descriptionLength: description?.length,
      action: 'DRAFT_SAVED' 
    });
  },
  
  draftRestored: (orderItemId) => {
    return disputeLogger.info('Draft restored from localStorage', { 
      orderItemId,
      action: 'DRAFT_RESTORED' 
    });
  },
  
  eligibilityCheck: (orderItemId, result) => {
    return disputeLogger.info('Eligibility check completed', {
      orderItemId,
      eligible: result.eligible,
      reason: result.message,
      action: 'ELIGIBILITY_CHECK'
    });
  },
  
  submitStarted: (orderItemId, description) => {
    return disputeLogger.info('Dispute submission started', {
      orderItemId,
      descriptionLength: description?.length,
      action: 'SUBMIT_STARTED'
    });
  },
  
  submitSuccess: (orderItemId, disputeId) => {
    return disputeLogger.success('Dispute submitted successfully', {
      orderItemId,
      disputeId,
      action: 'SUBMIT_SUCCESS'
    });
  },
  
  submitError: (orderItemId, error) => {
    return disputeLogger.error('Dispute submission failed', {
      orderItemId,
      error: error.message || error,
      action: 'SUBMIT_ERROR'
    });
  },
  
  cancelStarted: (disputeId) => {
    return disputeLogger.info('Dispute cancellation started', {
      disputeId,
      action: 'CANCEL_STARTED'
    });
  },
  
  cancelSuccess: (disputeId) => {
    return disputeLogger.success('Dispute cancelled successfully', {
      disputeId,
      action: 'CANCEL_SUCCESS'
    });
  },
  
  cancelError: (disputeId, error) => {
    return disputeLogger.error('Dispute cancellation failed', {
      disputeId,
      error: error.message || error,
      action: 'CANCEL_ERROR'
    });
  },
  
  listFetched: (count) => {
    return disputeLogger.debug('Dispute list fetched', {
      count,
      action: 'LIST_FETCHED'
    });
  },
  
  filterApplied: (filters) => {
    return disputeLogger.debug('Filters applied', {
      filters,
      action: 'FILTER_APPLIED'
    });
  }
};
