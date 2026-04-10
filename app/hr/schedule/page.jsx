'use client';
import { useState } from 'react';
import { motion } from 'framer-motion';
import Navbar from '@/app/components/layout/Navbar';

export default function SchedulePage() {
  const [candidateEmail, setCandidateEmail] = useState('');
  const [hrEmail, setHrEmail] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setMessage('');
    setError('');
    try {
      const res = await fetch('/api/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidateEmail, hrEmail, jobTitle, companyName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong.');
      setMessage(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
    <Navbar/>
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md p-8 bg-white rounded-2xl shadow-xl">
        <h1 className="text-3xl font-bold text-slate-800 text-center">Schedule AI Interview</h1>
        <form onSubmit={handleSubmit} className="mt-8 space-y-6">
            <InputField label="Company Name" type="text" value={companyName} onChange={e => setCompanyName(e.target.value)} />
            <InputField label="Job Title" type="text" value={jobTitle} onChange={e => setJobTitle(e.target.value)} required />
            <InputField label="Candidate's Email" type="email" value={candidateEmail} onChange={e => setCandidateEmail(e.target.value)} required />
            <InputField label="Your Email (for reports)" type="email" value={hrEmail} onChange={e => setHrEmail(e.target.value)} required />
            <button type="submit" disabled={isLoading} className="w-full py-3 bg-violet-600 text-white font-bold rounded-lg hover:bg-violet-700 disabled:bg-slate-400">
                {isLoading ? 'Sending...' : 'Send Invitation'}
            </button>
            {message && <p className="text-green-600 text-center">{message}</p>}
            {error && <p className="text-rose-600 text-center">{error}</p>}
        </form>
      </motion.div>
    </div>
    </>
  );
}

const InputField = ({ label, ...props }) => (
    <div>
        <label className="block text-sm font-medium text-slate-700">{label}{props.required && ' *'}</label>
        <input {...props} className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-violet-500 focus:border-violet-500" />
    </div>
);