import React, { useEffect, useState } from 'react';
import { FaStar, FaRegStar, FaThumbsUp, FaSpinner } from 'react-icons/fa';
import axios from 'axios';

const SellerReputation = ({ sellerId }) => {
  const [feedback, setFeedback] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchSellerFeedback = async () => {
      try {
        setLoading(true);
        const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:9999';
        const response = await axios.get('${API_URL}/api/sellers/${sellerId}/feedback');
        
        if (response.data.success) {
          setFeedback(response.data.feedback);
        }
      } catch (err) {
        console.error('Error fetching seller feedback:', err);
        setError('Failed to load seller reputation');
      } finally {
        setLoading(false);
      }
    };

    if (sellerId) {
      fetchSellerFeedback();
    }
  }, [sellerId]);

  const renderStars = (rating) => {
    return (
      <div className=\"flex items-center gap-1\">
        {[1, 2, 3, 4, 5].map((star) => (
          <span key={star} className=\"text-yellow-400\">
            {star <= Math.round(rating) ? <FaStar /> : <FaRegStar />}
          </span>
        ))}
      </div>
    );
  };

  const getReputationBadge = (positiveRate) => {
    if (positiveRate >= 95) return { text: 'Excellent', color: 'bg-green-100 text-green-800' };
    if (positiveRate >= 85) return { text: 'Very Good', color: 'bg-blue-100 text-blue-800' };
    if (positiveRate >= 70) return { text: 'Good', color: 'bg-yellow-100 text-yellow-800' };
    return { text: 'Fair', color: 'bg-gray-100 text-gray-800' };
  };

  if (loading) {
    return (
      <div className=\"flex items-center justify-center py-4\">
        <FaSpinner className=\"animate-spin text-blue-500\" />
        <span className=\"ml-2 text-gray-600\">Loading seller reputation...</span>
      </div>
    );
  }

  if (error || !feedback) {
    return null;
  }

  const badge = getReputationBadge(feedback.positiveRate);

  return (
    <div className=\"bg-white border border-gray-200 rounded-lg p-4 mb-6\">
      <h3 className=\"text-lg font-semibold mb-3 text-gray-800\">Seller Reputation</h3>
      
      <div className=\"space-y-3\">
        {/* Average Rating */}
        <div className=\"flex items-center justify-between\">
          <div className=\"flex items-center gap-2\">
            {renderStars(feedback.averageRating)}
            <span className=\"text-lg font-bold text-gray-800\">
              {feedback.averageRating.toFixed(1)}
            </span>
          </div>
          <span className=\"text-gray-600 text-sm\">
            ({feedback.totalReviews} reviews)
          </span>
        </div>

        {/* Positive Rate */}
        <div className=\"flex items-center justify-between\">
          <div className=\"flex items-center gap-2\">
            <FaThumbsUp className=\"text-green-500\" />
            <span className=\"text-gray-700\">Positive Feedback</span>
          </div>
          <div className=\"flex items-center gap-2\">
            <span className=\"font-bold text-gray-800\">
              {feedback.positiveRate.toFixed(1)}%
            </span>
            <span className={'px-2 py-1 rounded-full text-xs font-medium ${badge.color}'}>
              {badge.text}
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className=\"w-full bg-gray-200 rounded-full h-2\">
          <div
            className=\"bg-green-500 h-2 rounded-full transition-all duration-300\"
            style={{ width: '${feedback.positiveRate}%' }}
          ></div>
        </div>
      </div>
    </div>
  );
};

export default SellerReputation;
