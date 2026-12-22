import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/inter';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './styles.css';

// New versions install themselves. Also look for one whenever the installed app comes back to the front.
registerSW({
  immediate: true,
  onRegisteredSW: (_url, registration) => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) registration?.update().catch(() => {}); });
  },
});

class Boundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="boot">
        <p>Something went wrong. Your data is still stored on this device.</p>
        <p className="muted">{this.state.error.message}</p>
        <button className="btn" onClick={() => { location.hash = ''; location.reload(); }}>Reload</button>
      </div>
    );
  }
}

createRoot(document.getElementById('root')!).render(<StrictMode><Boundary><App /></Boundary></StrictMode>);
