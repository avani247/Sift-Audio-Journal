import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({ 
  children, 
  variant = 'primary', 
  className = '', 
  icon,
  ...props 
}) => {
  const baseStyles = "flex items-center justify-center gap-2 px-6 py-3 font-mono font-bold text-sm uppercase transition-all active:translate-x-1 active:translate-y-1 active:shadow-none disabled:opacity-50 disabled:cursor-not-allowed";
  
  const variants = {
    primary: "bg-sift-yellow border-3 border-sift-black shadow-hard text-sift-black hover:bg-yellow-300",
    secondary: "bg-white border-3 border-sift-black shadow-hard text-sift-black hover:bg-gray-50",
    danger: "bg-sift-red border-3 border-sift-black shadow-hard text-white hover:bg-red-600",
    ghost: "bg-transparent border-3 border-transparent text-sift-black hover:bg-gray-200"
  };

  return (
    <button 
      className={`${baseStyles} ${variants[variant]} ${className}`} 
      {...props}
    >
      {icon && <span className="w-5 h-5">{icon}</span>}
      {children}
    </button>
  );
};