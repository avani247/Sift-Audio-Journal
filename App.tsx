import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Mic, 
  Square, 
  Calendar as CalendarIcon, 
  Target, 
  Home, 
  Trash2, 
  Plus,
  Activity,
  CheckCircle,
  XCircle,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';

import { Goal, JournalEntry, Mood, Tab } from './types';
import { EMOTION_IMAGES } from './constants';
import { 
  subscribeToGoals, 
  subscribeToEntries, 
  addGoal, 
  deleteGoal, 
  saveEntry
} from './services/firebaseService';
import { analyzeJournalEntry } from './services/geminiService';
import { Button } from './components/Button';
import { Card } from './components/Card';

// --- Helper Functions ---

const getTodayString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDateForDisplay = (dateString: string) => {
  // Format: SAT NOV 22 2025
  const [year, month, day] = dateString.split('-').map(Number);
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString('en-US', { 
    weekday: 'short', 
    month: 'short', 
    day: '2-digit', 
    year: 'numeric' 
  }).replace(/,/g, '').toUpperCase();
};

const calculateDayScore = (mood: Mood, keywordsFound: boolean): number => {
  if (keywordsFound) {
    if (mood === Mood.Happy) return 10; // 9-10 range
    if (mood === Mood.Neutral) return 8; // 7-8 range
    if (mood === Mood.Sad || mood === Mood.Angry) return 4; // 3-4 range
  } else {
    if (mood === Mood.Happy) return 6; // 5-6 range
    if (mood === Mood.Neutral) return 5; // Midpoint fallback
    if (mood === Mood.Sad || mood === Mood.Angry) return 2; // 1-2 range
  }
  return 5;
};

// --- Main Component ---

const App: React.FC = () => {
  // State
  const [activeTab, setActiveTab] = useState<Tab>('HOME');
  const [goals, setGoals] = useState<Goal[]>([]);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  
  // Date State
  const [focusedDate, setFocusedDate] = useState<string>(getTodayString());
  const [calendarViewDate, setCalendarViewDate] = useState(new Date());

  // Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [recognition, setRecognition] = useState<any>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Logic State
  const [showSocratic, setShowSocratic] = useState(false);
  const [socraticResponse, setSocraticResponse] = useState('');
  const [tempTranscript, setTempTranscript] = useState(''); // Store raw transcript before save

  // Refs
  const recognitionRef = useRef<any>(null);
  const transcriptRef = useRef('');

  // Derived State
  const activeEntry = useMemo(() => {
    return entries.find(e => e.id === focusedDate) || null;
  }, [entries, focusedDate]);

  const isToday = focusedDate === getTodayString();

  // --- Initialization ---

  useEffect(() => {
    const unsubGoals = subscribeToGoals(setGoals);
    const unsubEntries = subscribeToEntries(setEntries);

    // Setup Speech Recognition
    if ('webkitSpeechRecognition' in window) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const SpeechRecognition = (window as any).webkitSpeechRecognition;
      const recognitionInstance = new SpeechRecognition();
      recognitionInstance.continuous = true;
      recognitionInstance.interimResults = true;
      recognitionInstance.lang = 'en-US';

      recognitionInstance.onresult = (event: any) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }
        
        if (finalTranscript) {
          const textChunk = ' ' + finalTranscript;
          setTranscript(prev => prev + textChunk);
          transcriptRef.current += textChunk;
        }
      };

      recognitionRef.current = recognitionInstance;
      setRecognition(recognitionInstance);
    }

    return () => {
      unsubGoals();
      unsubEntries();
    };
  }, []);

  // --- Handlers ---

  const toggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      handleStopRecording();
    } else {
      setTranscript(''); 
      transcriptRef.current = '';
      recognitionRef.current?.start();
      setIsRecording(true);
    }
  };

  const handleStopRecording = async () => {
    // Wait a bit to allow final chunks to process
    await new Promise(resolve => setTimeout(resolve, 500));

    // Use Ref to get the absolute latest transcript
    const currentTranscript = transcriptRef.current.trim(); 
    setTempTranscript(currentTranscript);

    if (!currentTranscript) {
      return;
    }

    try {
      const existing = activeEntry; 
      
      // Only show Socratic if it's the very first entry of TODAY
      if (!existing && isToday) {
        setShowSocratic(true);
      } else {
        // Append and Analyze immediately
        await processEntry(currentTranscript, existing);
      }
    } catch (error) {
      console.error("Error during recording stop flow:", error);
      setShowSocratic(true);
    }
  };

  const processEntry = async (textToProcess: string, existingEntry: JournalEntry | null, additionalContext?: string) => {
    setIsProcessing(true);
    setShowSocratic(false);

    try {
      let finalText = textToProcess;
      
      // If existing, we append. 
      if (existingEntry) {
        finalText = `${existingEntry.text}\n\n[LOG ${new Date().toLocaleTimeString()}]: ${textToProcess}`;
      }
      
      if (additionalContext) {
        finalText += `\n\n[SOCRATIC ANSWER]: ${additionalContext}`;
      }

      // 1. Keyword Matching
      const allKeywords = goals.flatMap(g => g.keywords.map(k => k.toLowerCase()));
      const keywordsFound = allKeywords.some(k => finalText.toLowerCase().includes(k));

      // 2. Gemini Analysis
      const analysis = await analyzeJournalEntry(finalText);

      // 3. Calculate Score
      const score = calculateDayScore(analysis.mood, keywordsFound);

      // 4. Construct Entry
      const newEntry: JournalEntry = {
        id: focusedDate, // Use the currently focused date
        text: finalText,
        mood: analysis.mood,
        dayScore: score,
        summary: analysis.summary,
        wins: analysis.wins,
        blockers: analysis.blockers,
        keywordsFound: keywordsFound,
        createdAt: existingEntry ? existingEntry.createdAt : Date.now()
      };

      // 5. Save
      await saveEntry(newEntry);
      
      // Cleanup
      setTranscript(''); 
      transcriptRef.current = '';
      setSocraticResponse('');
    } catch (err) {
      console.error("Process entry failed:", err);
      alert("We couldn't save your entry right now. Please check your connection.");
    } finally {
      setIsProcessing(false);
    }
  };

  // --- Views ---

  const renderHome = () => (
    <div className="flex flex-col min-h-screen pb-32">
      {/* Top Bar */}
      <div className="flex justify-between items-start pt-6 px-4 mb-10">
        <div className="border-3 border-black bg-white px-3 py-1 font-mono font-bold text-sm shadow-hard-sm uppercase tracking-wider">
          {formatDateForDisplay(focusedDate)}
        </div>
        <div className="font-sans font-black text-3xl tracking-tighter">SIFT.</div>
      </div>

      {/* Hero Interaction Zone */}
      <div className="flex flex-col items-center justify-center gap-8 mb-12">
        
        {/* Dynamic Headline */}
        <div className="w-full px-6 text-center min-h-[140px] flex items-center justify-center">
          {isRecording ? (
            <p className="font-mono text-xl animate-pulse whitespace-pre-wrap">
              {transcript || "Listening..."}
            </p>
          ) : (
            <h1 className="text-4xl md:text-5xl font-black leading-[0.9] tracking-tight text-center">
              {activeEntry 
                ? "Here's the breakdown." 
                : isToday 
                  ? "Hey, how's the chaos?" 
                  : "No records for this day."}
            </h1>
          )}
        </div>

        {/* Action Button */}
        {(!activeEntry && !isToday && !isRecording) ? (
          <div className="flex flex-col items-center gap-4">
             <p className="font-mono text-sm font-bold">WOULD YOU LIKE TO ADD ONE?</p>
             <button 
              onClick={toggleRecording}
              className="px-8 py-4 bg-sift-yellow border-3 border-black shadow-hard font-sans font-black text-lg hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all"
             >
               ADD ENTRY
             </button>
          </div>
        ) : (
          <>
            <button 
              onClick={toggleRecording}
              disabled={isProcessing}
              className={`
                relative w-48 h-48 rounded-full border-4 border-black 
                flex items-center justify-center transition-all duration-200 z-10
                ${isRecording 
                  ? 'bg-white shadow-none translate-y-2 translate-x-2' 
                  : 'bg-sift-red shadow-hard-lg hover:-translate-y-1 hover:shadow-hard-xl active:translate-y-1 active:shadow-none'
                }
              `}
            >
              {isProcessing ? (
                <Activity size={64} className="animate-spin text-black" />
              ) : isRecording ? (
                <Square size={56} className="fill-black text-black" />
              ) : (
                <Mic size={64} className="text-black" strokeWidth={2.5} />
              )}
            </button>
            <p className="font-mono text-xs md:text-sm text-gray-500 uppercase tracking-widest">
              {isProcessing ? "SIFTING DATA..." : isRecording ? "TAP TO ANALYZE" : "PRESS RECORD. NO FILTER NEEDED."}
            </p>
          </>
        )}
      </div>

      {/* Existing Data (Below the fold/scrollable) */}
      {activeEntry && !isRecording && (
        <div className="px-4 animate-in fade-in slide-in-from-bottom-8 duration-500">
          <div className="flex items-center gap-4 mb-6">
            <div className="h-0.5 bg-black flex-1"></div>
            <span className="font-mono font-bold text-xs bg-black text-white px-2 py-1">ANALYSIS</span>
            <div className="h-0.5 bg-black flex-1"></div>
          </div>

          <Card color={activeEntry.dayScore >= 7 ? 'yellow' : activeEntry.dayScore <= 4 ? 'white' : 'purple'} className="flex flex-row gap-4 items-center justify-between mb-6">
            <div>
              <h3 className="font-mono text-xs font-bold uppercase mb-1">Day Score</h3>
              <div className="text-6xl font-sans font-black">{activeEntry.dayScore}/10</div>
            </div>
            <div className="w-24 h-24 border-3 border-black shadow-hard-sm overflow-hidden bg-white">
              <img 
                src={EMOTION_IMAGES[activeEntry.mood]} 
                alt={activeEntry.mood}
                className="w-full h-full object-cover grayscale hover:grayscale-0 transition-all"
              />
            </div>
          </Card>

          <Card className="space-y-4">
             <div className="font-mono text-xs font-bold mb-2">SUMMARY</div>
             <p className="font-mono text-sm leading-relaxed">{activeEntry.summary}</p>
             
             <div className="grid grid-cols-1 gap-4 mt-4">
               <div className="border-3 border-black p-3 bg-white">
                 <h4 className="font-bold font-sans text-sm mb-2 flex items-center gap-2">
                   <CheckCircle size={16} /> WINS
                 </h4>
                 <ul className="list-disc list-inside font-mono text-xs space-y-1">
                   {activeEntry.wins.map((w, i) => <li key={i}>{w}</li>)}
                 </ul>
               </div>
               <div className="border-3 border-black p-3 bg-white">
                 <h4 className="font-bold font-sans text-sm mb-2 flex items-center gap-2">
                   <XCircle size={16} /> BLOCKERS
                 </h4>
                 <ul className="list-disc list-inside font-mono text-xs space-y-1">
                   {activeEntry.blockers.map((b, i) => <li key={i}>{b}</li>)}
                 </ul>
               </div>
             </div>
          </Card>
        </div>
      )}

      {/* Socratic Modal */}
      {showSocratic && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
           <Card color="yellow" className="w-full max-w-md border-4 shadow-hard-lg">
              <h2 className="font-sans text-2xl mb-4 uppercase">First Log Detected</h2>
              <p className="font-mono text-sm mb-6 font-bold">
                "I noticed this is your first log today. Did you make any progress on your goals?"
              </p>
              
              <input 
                type="text" 
                className="w-full border-3 border-black p-3 font-mono text-sm mb-4 shadow-hard-sm"
                placeholder="Type answer here..."
                value={socraticResponse}
                onChange={(e) => setSocraticResponse(e.target.value)}
              />

              <div className="flex flex-col gap-3">
                <Button 
                  variant="primary"
                  onClick={() => processEntry(tempTranscript, null, socraticResponse)}
                >
                  SUBMIT ANSWER & SAVE
                </Button>
                <Button 
                  variant="ghost" 
                  onClick={() => processEntry(tempTranscript, null)}
                >
                  NO, JUST SAVE
                </Button>
              </div>
           </Card>
        </div>
      )}
    </div>
  );

  const renderGoals = () => {
    // Calculate frequency for chart (Last 7 days relative to today)
    const chartData = goals.map(g => {
      const hitCount = entries.filter(e => {
        return g.keywords.some(k => e.text.toLowerCase().includes(k.toLowerCase()));
      }).length;
      return {
        name: g.title,
        hits: hitCount
      };
    });

    return (
      <div className="flex flex-col gap-6 pb-24 pt-6 px-4">
        <h1 className="text-4xl font-sans uppercase tracking-tighter">Targets</h1>

        {/* Stats */}
        <Card className="h-64">
          <h3 className="font-mono text-xs font-bold uppercase mb-4">Goal Frequency (All Time)</h3>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
               <XAxis dataKey="name" tick={{fontFamily: 'Space Mono', fontSize: 10}} stroke="#000" />
               <YAxis stroke="#000" allowDecimals={false} />
               <Tooltip 
                 contentStyle={{ border: '3px solid black', boxShadow: '4px 4px 0 0 black', fontFamily: 'Space Mono' }}
                 cursor={{fill: 'rgba(0,0,0,0.1)'}}
               />
               <Bar dataKey="hits" fill="#FFDE00" stroke="#000" strokeWidth={3} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <NewGoalForm />

        <div className="space-y-4">
          {goals.map(goal => (
            <Card key={goal.id} className="flex justify-between items-center group hover:translate-x-1 transition-transform">
              <div>
                <h3 className="font-bold font-sans text-lg uppercase">{goal.title}</h3>
                <div className="flex flex-wrap gap-2 mt-2">
                  {goal.keywords.map((k, i) => (
                    <span key={i} className="text-[10px] font-mono bg-black text-white px-1.5 py-0.5">
                      {k}
                    </span>
                  ))}
                </div>
              </div>
              <button 
                onClick={() => deleteGoal(goal.id)}
                className="p-3 bg-sift-red border-3 border-black text-white shadow-hard-sm hover:bg-red-600 transition-colors"
              >
                <Trash2 size={18} />
              </button>
            </Card>
          ))}
        </div>
      </div>
    );
  };

  const renderCalendar = () => {
    const year = calendarViewDate.getFullYear();
    const month = calendarViewDate.getMonth();
    
    // First day of month (0-6)
    const firstDay = new Date(year, month, 1).getDay();
    // Days in month
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    
    // Create grid array
    const grid = [];
    // Add empty slots
    for (let i = 0; i < firstDay; i++) {
      grid.push(null);
    }
    // Add days
    for (let i = 1; i <= daysInMonth; i++) {
      grid.push(i);
    }

    const monthName = calendarViewDate.toLocaleString('default', { month: 'long', year: 'numeric' }).toUpperCase();

    const changeMonth = (delta: number) => {
      setCalendarViewDate(new Date(year, month + delta, 1));
    };

    return (
      <div className="flex flex-col h-full pt-6 px-4 pb-24">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
           <button onClick={() => changeMonth(-1)} className="p-2 hover:bg-gray-200 rounded-full">
             <ArrowLeft className="w-6 h-6" />
           </button>
           <h2 className="font-sans font-black text-3xl tracking-tighter">{monthName}</h2>
           <button onClick={() => changeMonth(1)} className="p-2 hover:bg-gray-200 rounded-full">
             <ArrowRight className="w-6 h-6" />
           </button>
        </div>

        {/* Days of Week */}
        <div className="grid grid-cols-7 gap-2 mb-4 text-center">
          {['S','M','T','W','T','F','S'].map((d, i) => (
            <div key={i} className="font-sans font-black text-gray-400">{d}</div>
          ))}
        </div>

        {/* Grid */}
        <div className="grid grid-cols-7 gap-2">
          {grid.map((day, idx) => {
             if (!day) return <div key={idx} className="aspect-square" />;

             const dateStr = `${year}-${String(month + 1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
             const entryExists = entries.some(e => e.id === dateStr);
             const isTodayCell = dateStr === getTodayString();
             const isFocused = dateStr === focusedDate;
             
             // Check if future
             const isFuture = dateStr > getTodayString();

             let bgColor = 'bg-white';
             if (entryExists) {
                bgColor = isTodayCell ? 'bg-sift-yellow' : 'bg-gray-300';
             }

             return (
               <button 
                 key={idx}
                 disabled={isFuture}
                 onClick={() => {
                   setFocusedDate(dateStr);
                   setActiveTab('HOME');
                 }}
                 className={`
                   aspect-square border-3 border-black font-sans font-bold text-lg
                   flex items-center justify-center transition-all 
                   ${!isFuture ? 'hover:translate-y-[-2px] hover:shadow-hard-sm' : ''}
                   ${bgColor}
                   ${isFocused ? 'ring-4 ring-black ring-offset-2' : ''}
                   ${isFuture ? 'opacity-20 cursor-not-allowed bg-gray-100' : ''}
                 `}
               >
                 {day}
               </button>
             );
          })}
        </div>
        
        {/* Legend */}
        <div className="mt-8 flex gap-4 justify-center flex-wrap">
           <div className="flex items-center gap-2">
             <div className="w-4 h-4 bg-sift-yellow border-2 border-black"></div>
             <span className="font-mono text-[10px] font-bold uppercase">Happy</span>
           </div>
           <div className="flex items-center gap-2">
             <div className="w-4 h-4 bg-[#A29BFE] border-2 border-black"></div>
             <span className="font-mono text-[10px] font-bold uppercase">Neutral/Bad</span>
           </div>
           <div className="flex items-center gap-2">
             <div className="w-4 h-4 bg-gray-300 border-2 border-black"></div>
             <span className="font-mono text-[10px] font-bold uppercase">Late Entry</span>
           </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-sift-bg text-sift-black max-w-md mx-auto relative font-sans border-x-0 md:border-x-3 md:border-black md:shadow-2xl">
      {/* Content Area */}
      <main className="min-h-screen">
        {activeTab === 'HOME' && renderHome()}
        {activeTab === 'LOG' && renderCalendar()}
        {activeTab === 'GOALS' && renderGoals()}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t-3 border-black p-2 pb-6 z-40 max-w-md mx-auto">
        <div className="grid grid-cols-3 gap-2">
          <NavButton 
            isActive={activeTab === 'HOME'} 
            onClick={() => setActiveTab('HOME')}
            icon={<Home />}
            label="TODAY"
          />
          <NavButton 
            isActive={activeTab === 'LOG'} 
            onClick={() => setActiveTab('LOG')}
            icon={<CalendarIcon />}
            label="LOG"
          />
          <NavButton 
            isActive={activeTab === 'GOALS'} 
            onClick={() => setActiveTab('GOALS')}
            icon={<Target />}
            label="GOALS"
          />
        </div>
      </nav>
    </div>
  );
};

// --- Sub Components ---

const NavButton: React.FC<{isActive: boolean, onClick: () => void, icon: React.ReactNode, label: string}> = ({
  isActive, onClick, icon, label
}) => (
  <button 
    onClick={onClick}
    className={`
      flex flex-col items-center justify-center py-2 border-3 transition-all
      ${isActive 
        ? 'bg-sift-purple border-black shadow-[inset_2px_2px_0px_0px_rgba(0,0,0,1)] translate-y-1' 
        : 'bg-transparent border-transparent opacity-50 hover:opacity-100'}
    `}
  >
    {icon}
    <span className="text-[10px] font-mono font-bold mt-1">{label}</span>
  </button>
);

const NewGoalForm = () => {
  const [title, setTitle] = useState('');
  const [keywords, setKeywords] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(!title || !keywords) return;
    await addGoal(title, keywords);
    setTitle('');
    setKeywords('');
  };

  return (
    <form onSubmit={handleSubmit} className="border-3 border-black bg-white p-4 shadow-hard relative">
      <h3 className="font-mono text-xs font-bold uppercase mb-3 flex items-center gap-2">
        <Plus size={16}/> Create Target
      </h3>
      <input 
        value={title}
        onChange={e => setTitle(e.target.value)}
        placeholder="GOAL TITLE (e.g. FITNESS)"
        className="w-full border-3 border-black p-2 font-mono text-sm mb-2 focus:outline-none focus:bg-yellow-50"
      />
      <input 
        value={keywords}
        onChange={e => setKeywords(e.target.value)}
        placeholder="KEYWORDS (gym, run, water)"
        className="w-full border-3 border-black p-2 font-mono text-sm mb-4 focus:outline-none focus:bg-yellow-50"
      />
      <Button type="submit" className="w-full" variant="primary">SAVE TARGET</Button>
    </form>
  );
};

export default App;