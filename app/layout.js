import './globals.css';
import { Toaster } from 'sonner';

export const metadata = {
  title: 'FeedbackHire AI — From application to decision, every candidate gets meaningful feedback.',
  description:
    'AI-powered recruitment that screens candidates faster and gives every applicant actionable, personalized feedback.'
};

const App = ({ children }) => {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  );
};

export default App;
