import React, { useEffect, useState } from 'react';
import { formatPhTime, timeAgo } from '../utils/dateTime';

const TimeAgo = ({ timestamp, className = '' }) => {
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 60000);
    return () => clearInterval(id);
  }, []);

  return (
    <span className={className} title={formatPhTime(timestamp)}>
      {timeAgo(timestamp)}
    </span>
  );
};

export default TimeAgo;
