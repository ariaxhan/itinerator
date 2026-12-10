import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { submitQuiz } from './Quiz'; // Import the submitQuiz function from the Quiz component



const Surprise = () => {
  const [submitted, setSubmitted] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!submitted) {
      setSubmitted(true);
      const defaultAnswers = {
        city: '',
        timeframe: '',
        activities: '',
        budget: '',
        companions: '',
        transportation: '',
        interests: '',
        weather: '',
        requirements: '',
        visitedBefore: ''
      };

      submitQuiz(defaultAnswers, navigate);
    }
  }, [submitted, navigate]);

  return null; // No need to render anything
};

export default Surprise;