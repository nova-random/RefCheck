import { Scene, useScene } from 'beatdeck';
import { Mcp, Step, Top } from '../parts';
import claude from '../assets/claude.png';
import elevenlabs from '../assets/elevenlabs.png';
import nova from '../assets/nova.png';
import supabase from '../assets/supabase.png';
import nextjs from '../assets/nextjs.png';
import vercel from '../assets/vercel.png';
import linkedin from '../assets/linkedin.png';
import infojobs from '../assets/infojobs.png';
import indeed from '../assets/indeed.png';
import greenhouse from '../assets/greenhouse.png';
import lever from '../assets/lever.png';
import ashby from '../assets/ashby.png';
import personio from '../assets/personio.png';
import workable from '../assets/workable.png';

const RUNS_ON = [['Claude API', claude], ['ElevenLabs', elevenlabs], ['Nova', nova], ['Supabase', supabase], ['Next.js', nextjs], ['Vercel', vercel]] as const;
const FROM = [['LinkedIn', linkedin], ['InfoJobs', infojobs], ['Indeed', indeed], ['Greenhouse', greenhouse], ['Lever', lever], ['Ashby', ashby], ['Personio', personio], ['Workable', workable]] as const;

const ASK = ['get_overview', 'list_jobs', 'list_candidates', 'get_candidate', 'get_job_status', 'get_report_pdf'];
const ADD = ['check_cv', 'add_candidate', 'create_job', 'import_jobs'];
const CALLS = ['list_jobs', 'add_candidate × 3', 'get_job_status'];

const Tick = () => (
  <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8.4l2.6 2.6L12 5.3" /></svg>
);

function Demo_() {
  const { here, b } = useScene();
  return (
    <section className="slide s-tech">
      <Top right="2 · Solution · Live demo" />
      <h2>
        <Step on={here} as="span" style={{ display: 'block' }}>Launch the whole check from your AI assistant.</Step>
        <Step on={here} delay={160} as="span" className="second">Drop the CVs in the chat. The agent does the rest.</Step>
      </h2>

      <div className="mcp-grid">
        <Step on={here} delay={380} className="chat">
          <div className="chat-bar">
            <span className="lights"><i /><i /><i /></span>
            <span className="app"><img src={claude} alt="" />Claude</span>
            <span className="conn"><Mcp size={22} />RefCheck<span className="dot" /></span>
          </div>
          <div className="chat-body">
            <Step on={here} delay={620} as="p" className="msg user">Here are three CVs for the Java role. Check them.</Step>
            <Step on={here} delay={900} className="calls">
              {CALLS.map((c) => <span key={c} className="call"><Mcp size={20} /><code>{c}</code><Tick /></span>)}
            </Step>
            <Step on={here} delay={1200} as="p" className="msg bot">
              Done, the check is running on all three. The records contradict a job title on the first CV, so the RefCheck agent is already asking a former colleague. I&apos;ll tell you when they answer.
            </Step>
          </div>
          <p className="chat-note">Illustration. The tools are the real ones.</p>
        </Step>

        <Step on={here} delay={520} className="tools">
          <p className="label">10 tools, one endpoint</p>
          <p className="group">Ask</p>
          <div className="chips">{ASK.map((t) => <code key={t}>{t}</code>)}</div>
          <p className="group">Add</p>
          <div className="chips">{ADD.map((t) => <code key={t}>{t}</code>)}</div>
          <p className="works">One MCP server: Claude, Cursor, VS Code, Gemini CLI.</p>
        </Step>
      </div>

      <div className="logo-strip">
        <Step on={here && b >= 1} className="lrow">
          <p className="label">Runs on</p>
          <ul className="logo-row small">
            <li><span className="logo logo-mcp"><Mcp size={22} /></span>MCP</li>
            {RUNS_ON.map(([name, src]) => <li key={name}><img className="logo" src={src} alt="" />{name}</li>)}
          </ul>
        </Step>
        <Step on={here && b >= 1} delay={180} className="lrow">
          <p className="label">Job posts and CVs from</p>
          <ul className="logo-row small">
            {FROM.map(([name, src]) => <li key={name}><img className="logo" src={src} alt="" />{name}</li>)}
          </ul>
        </Step>
      </div>
    </section>
  );
}

/** 05 DEMO: the backdrop that stays on screen during the live demo. */
export const Demo = () => <Scene index={4}><Demo_ /></Scene>;
