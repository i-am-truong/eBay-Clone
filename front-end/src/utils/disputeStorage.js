/**
 * Dispute Form Storage Utility
 * Provides auto-save functionality for dispute forms to prevent data loss on page reload
 */

const DISPUTE_DRAFT_KEY = 'shopii_dispute_drafts';
const DISPUTE_FILTERS_KEY = 'shopii_dispute_filters';
const DRAFT_EXPIRY_HOURS = 24; // Drafts expire after 24 hours

/**
 * Save a dispute draft
 */
export const saveDisputeDraft = (orderItemId, formData) => {
  try {
    const drafts = getDrafts();
    drafts[orderItemId] = {
      ...formData,
      timestamp: Date.now()
    };
    localStorage.setItem(DISPUTE_DRAFT_KEY, JSON.stringify(drafts));
    return true;
  } catch (error) {
    console.error('Error saving dispute draft:', error);
    return false;
  }
};

/**
 * Get a dispute draft
 */
export const getDisputeDraft = (orderItemId) => {
  try {
    const drafts = getDrafts();
    const draft = drafts[orderItemId];
    
    // Check if draft has expired
    if (draft && isExpired(draft.timestamp)) {
      deleteDisputeDraft(orderItemId);
      return null;
    }
    
    return draft || null;
  } catch (error) {
    console.error('Error getting dispute draft:', error);
    return null;
  }
};

/**
 * Delete a dispute draft
 */
export const deleteDisputeDraft = (orderItemId) => {
  try {
    const drafts = getDrafts();
    delete drafts[orderItemId];
    localStorage.setItem(DISPUTE_DRAFT_KEY, JSON.stringify(drafts));
    return true;
  } catch (error) {
    console.error('Error deleting dispute draft:', error);
    return false;
  }
};

/**
 * Get all drafts
 */
const getDrafts = () => {
  try {
    const stored = localStorage.getItem(DISPUTE_DRAFT_KEY);
    if (!stored) return {};
    
    const drafts = JSON.parse(stored);
    
    // Clean up expired drafts
    const now = Date.now();
    Object.keys(drafts).forEach(key => {
      if (isExpired(drafts[key].timestamp)) {
        delete drafts[key];
      }
    });
    
    localStorage.setItem(DISPUTE_DRAFT_KEY, JSON.stringify(drafts));
    return drafts;
  } catch (error) {
    console.error('Error reading drafts:', error);
    return {};
  }
};

/**
 * Check if a timestamp is expired
 */
const isExpired = (timestamp) => {
  const expiryTime = DRAFT_EXPIRY_HOURS * 60 * 60 * 1000; // Convert hours to milliseconds
  return Date.now() - timestamp > expiryTime;
};

/**
 * Clear all dispute drafts
 */
export const clearAllDisputeDrafts = () => {
  try {
    localStorage.removeItem(DISPUTE_DRAFT_KEY);
    return true;
  } catch (error) {
    console.error('Error clearing all drafts:', error);
    return false;
  }
};

/**
 * Get all draft order item IDs
 */
export const getAllDraftIds = () => {
  try {
    const drafts = getDrafts();
    return Object.keys(drafts);
  } catch (error) {
    console.error('Error getting draft IDs:', error);
    return [];
  }
};

/**
 * Save MyDisputes page filters
 */
export const saveDisputeFilters = (filters) => {
  try {
    localStorage.setItem(DISPUTE_FILTERS_KEY, JSON.stringify({
      ...filters,
      timestamp: Date.now()
    }));
    return true;
  } catch (error) {
    console.error('Error saving dispute filters:', error);
    return false;
  }
};

/**
 * Get saved MyDisputes page filters
 */
export const getDisputeFilters = () => {
  try {
    const stored = localStorage.getItem(DISPUTE_FILTERS_KEY);
    if (!stored) return null;
    
    const data = JSON.parse(stored);
    
    // Check if filters have expired (24 hours)
    if (isExpired(data.timestamp)) {
      localStorage.removeItem(DISPUTE_FILTERS_KEY);
      return null;
    }
    
    return data;
  } catch (error) {
    console.error('Error getting dispute filters:', error);
    return null;
  }
};

/**
 * Clear saved filters
 */
export const clearDisputeFilters = () => {
  try {
    localStorage.removeItem(DISPUTE_FILTERS_KEY);
    return true;
  } catch (error) {
    console.error('Error clearing dispute filters:', error);
    return false;
  }
};
