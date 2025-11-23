import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  color?: 'white' | 'purple' | 'yellow';
}

export const Card: React.FC<CardProps> = ({ children, className = '', color = 'white' }) => {
  const bgColors = {
    white: 'bg-white',
    purple: 'bg-sift-purple',
    yellow: 'bg-sift-yellow'
  };

  return (
    <div className={`border-3 border-sift-black shadow-hard p-6 ${bgColors[color]} ${className}`}>
      {children}
    </div>
  );
};