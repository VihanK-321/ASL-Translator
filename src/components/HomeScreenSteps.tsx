import React from 'react';

/** How to add the app to an iPhone's or iPad's home screen (sign-in screen and user guide). */
export const HomeScreenSteps: React.FC<{ className?: string }> = ({ className = '' }) => (
  <ol className={`list-decimal pl-5 ${className}`}>
    <li>Tap your browser's Share button (a square with an arrow pointing up).</li>
    <li>
      Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
    </li>
    <li>Open Easy ASL from its new icon and sign in there once.</li>
  </ol>
);
