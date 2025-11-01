/**
 * Dispute Form Storage Utility
 * Provides auto-save functionality for dispute forms to prevent data loss
 */

const DISPUTE_DRAFT_KEY = 'shopii_dispute_drafts';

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
  } catch (error) {
    console.error('Error saving dispute draft:', error);
  }
};

/**
 * Get a dispute draft
 */
export const getDisputeDraft = (orderItemId) => {
  try {
    const drafts = getDrafts();
    return drafts[orderItemId] || null;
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
  } catch (error) {
    console.error('Error deleting dispute draft:', error);
  }
};

/**
 * Get all drafts
 */
const getDrafts = () => {
  try {
    const stored = localStorage.getItem(DISPUTE_DRAFT_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch (error) {
    console.error('Error reading drafts:', error);
    return {};
  }
};

/**
 * Clear all dispute drafts
 */
export const clearAllDisputeDrafts = () => {
  try {
    localStorage.removeItem(DISPUTE_DRAFT_KEY);
  } catch (error) {
    console.error('Error clearing all drafts:', error);
  }
};
