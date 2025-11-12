import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  getAllLogs,
  getLogStats,
  clearAllLogs,
  exportLogsAsJSON,
  exportLogsAsCSV,
  LOG_LEVELS
} from '../../utils/disputeLogger';
import {
  FaSearch,
  FaFilter,
  FaDownload,
  FaTrash,
  FaChevronDown,
  FaChevronUp,
  FaClock,
  FaInfoCircle,
  FaExclamationTriangle,
  FaTimes,
  FaCheck,
  FaBug
} from 'react-icons/fa';
import { format } from 'date-fns';

const DisputeLogViewer = () => {
  const [logs, setLogs] = useState([]);
  const [filteredLogs, setFilteredLogs] = useState([]);
  const [stats, setStats] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [expandedLog, setExpandedLog] = useState(null);
  const [showExportMenu, setShowExportMenu] = useState(false);

  // Load logs on mount and set up auto-refresh
  useEffect(() => {
    loadLogs();
    const interval = setInterval(loadLogs, 5000); // Refresh every 5 seconds
    return () => clearInterval(interval);
  }, []);

  // Apply filters when search or level changes
  useEffect(() => {
    applyFilters();
  }, [searchQuery, levelFilter, logs]);

  const loadLogs = () => {
    const allLogs = getAllLogs();
    setLogs(allLogs);
    setStats(getLogStats());
  };

  const applyFilters = () => {
    let filtered = [...logs];

    // Apply level filter
    if (levelFilter) {
      filtered = filtered.filter(log => log.level === levelFilter);
    }

    // Apply search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(log => {
        const messageMatch = log.message.toLowerCase().includes(query);
        const contextMatch = JSON.stringify(log.context).toLowerCase().includes(query);
        const idMatch = log.id.toLowerCase().includes(query);
        return messageMatch || contextMatch || idMatch;
      });
    }

    setFilteredLogs(filtered);
  };

  const handleClearLogs = () => {
    if (window.confirm('Are you sure you want to clear all logs? This action cannot be undone.')) {
      clearAllLogs();
      loadLogs();
    }
  };

  const toggleLogExpansion = (logId) => {
    setExpandedLog(expandedLog === logId ? null : logId);
  };

  const getLevelIcon = (level) => {
    switch (level) {
      case LOG_LEVELS.DEBUG:
        return <FaBug className="text-gray-600" />;
      case LOG_LEVELS.INFO:
        return <FaInfoCircle className="text-blue-600" />;
      case LOG_LEVELS.WARN:
        return <FaExclamationTriangle className="text-yellow-600" />;
      case LOG_LEVELS.ERROR:
        return <FaTimes className="text-red-600" />;
      case LOG_LEVELS.SUCCESS:
        return <FaCheck className="text-green-600" />;
      default:
        return <FaInfoCircle className="text-gray-600" />;
    }
  };

  const getLevelBadgeColor = (level) => {
    switch (level) {
      case LOG_LEVELS.DEBUG:
        return 'bg-gray-100 text-gray-700 border-gray-300';
      case LOG_LEVELS.INFO:
        return 'bg-blue-100 text-blue-700 border-blue-300';
      case LOG_LEVELS.WARN:
        return 'bg-yellow-100 text-yellow-700 border-yellow-300';
      case LOG_LEVELS.ERROR:
        return 'bg-red-100 text-red-700 border-red-300';
      case LOG_LEVELS.SUCCESS:
        return 'bg-green-100 text-green-700 border-green-300';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-300';
    }
  };

  const formatTimestamp = (timestamp) => {
    try {
      return format(new Date(timestamp), 'yyyy-MM-dd HH:mm:ss.SSS');
    } catch {
      return timestamp;
    }
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-800 mb-2">Dispute System Debug Logs</h1>
        <p className="text-gray-600">
          Track and debug dispute system activities with timestamped logs and unique IDs
        </p>
      </div>

      {/* Statistics */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mb-6">
          <div className="bg-white p-4 rounded-lg border shadow-sm">
            <div className="text-2xl font-bold text-gray-800">{stats.total}</div>
            <div className="text-sm text-gray-600">Total Logs</div>
          </div>
          {Object.entries(stats.byLevel).map(([level, count]) => (
            <div key={level} className="bg-white p-4 rounded-lg border shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                {getLevelIcon(level)}
                <div className="text-xl font-bold text-gray-800">{count}</div>
              </div>
              <div className="text-sm text-gray-600">{level}</div>
            </div>
          ))}
        </div>
      )}

      {/* Controls */}
      <div className="bg-white p-4 rounded-lg border shadow-sm mb-6">
        <div className="flex flex-wrap gap-3">
          {/* Search */}
          <div className="flex-1 min-w-[200px]">
            <div className="relative">
              <input
                type="text"
                placeholder="Search logs (message, context, ID)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full border rounded-lg pl-10 pr-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <FaSearch className="absolute left-3 top-3 text-gray-400" />
            </div>
          </div>

          {/* Level Filter */}
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="border rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Levels</option>
            {Object.values(LOG_LEVELS).map(level => (
              <option key={level} value={level}>{level}</option>
            ))}
          </select>

          {/* Export Button */}
          <div className="relative">
            <button
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <FaDownload /> Export
            </button>
            <AnimatePresence>
              {showExportMenu && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="absolute right-0 mt-2 bg-white border rounded-lg shadow-lg overflow-hidden z-10"
                >
                  <button
                    onClick={() => {
                      exportLogsAsJSON();
                      setShowExportMenu(false);
                    }}
                    className="block w-full text-left px-4 py-2 hover:bg-gray-100 transition-colors"
                  >
                    Export as JSON
                  </button>
                  <button
                    onClick={() => {
                      exportLogsAsCSV();
                      setShowExportMenu(false);
                    }}
                    className="block w-full text-left px-4 py-2 hover:bg-gray-100 transition-colors"
                  >
                    Export as CSV
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Clear Button */}
          <button
            onClick={handleClearLogs}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
          >
            <FaTrash /> Clear All
          </button>
        </div>
      </div>

      {/* Logs List */}
      <div className="space-y-2">
        {filteredLogs.length === 0 ? (
          <div className="bg-gray-50 border rounded-lg p-8 text-center">
            <p className="text-gray-600">No logs found</p>
          </div>
        ) : (
          filteredLogs.map((log) => (
            <motion.div
              key={log.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white border rounded-lg shadow-sm overflow-hidden"
            >
              {/* Log Header */}
              <div
                className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 transition-colors"
                onClick={() => toggleLogExpansion(log.id)}
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  {/* Level Icon */}
                  <div className="flex-shrink-0">
                    {getLevelIcon(log.level)}
                  </div>

                  {/* Log Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium border ${getLevelBadgeColor(log.level)}`}>
                        {log.level}
                      </span>
                      <span className="text-xs text-gray-500 font-mono">{log.id}</span>
                    </div>
                    <div className="text-sm font-medium text-gray-800 truncate">
                      {log.message}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-500 mt-1">
                      <FaClock className="flex-shrink-0" />
                      <span>{formatTimestamp(log.timestamp)}</span>
                      {log.context.action && (
                        <>
                          <span>•</span>
                          <span className="font-mono">{log.context.action}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Expand Icon */}
                  <div className="flex-shrink-0">
                    {expandedLog === log.id ? <FaChevronUp /> : <FaChevronDown />}
                  </div>
                </div>
              </div>

              {/* Expanded Details */}
              <AnimatePresence>
                {expandedLog === log.id && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="border-t bg-gray-50"
                  >
                    <div className="p-4 space-y-3">
                      {/* Context */}
                      {Object.keys(log.context).length > 0 && (
                        <div>
                          <div className="text-xs font-semibold text-gray-700 mb-1">Context:</div>
                          <pre className="bg-white border rounded p-3 text-xs overflow-x-auto">
                            {JSON.stringify(log.context, null, 2)}
                          </pre>
                        </div>
                      )}

                      {/* URL */}
                      <div>
                        <div className="text-xs font-semibold text-gray-700 mb-1">URL:</div>
                        <div className="text-xs text-gray-600 font-mono break-all">{log.url}</div>
                      </div>

                      {/* User Agent */}
                      <div>
                        <div className="text-xs font-semibold text-gray-700 mb-1">User Agent:</div>
                        <div className="text-xs text-gray-600 break-all">{log.userAgent}</div>
                      </div>

                      {/* Full Timestamp */}
                      <div>
                        <div className="text-xs font-semibold text-gray-700 mb-1">Full Timestamp:</div>
                        <div className="text-xs text-gray-600 font-mono">{log.timestamp}</div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
};

export default DisputeLogViewer;
