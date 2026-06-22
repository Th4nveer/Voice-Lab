import { NavLink } from 'react-router-dom';
import { Mic, Volume2, Settings2, Activity, ShieldAlert, MessageSquare } from 'lucide-react';
import styles from './Sidebar.module.css';

const Sidebar = () => {
  return (
    <aside className="sidebar">
      <div className={styles.logoContainer}>
        <div className={styles.logoIcon}>
          <Activity size={20} color="var(--primary)" />
        </div>
        <span className={styles.logoText}>Voice Lab</span>
      </div>

      <div className={styles.navSection}>
        <h4 className={styles.navSectionTitle}>MODELS</h4>
        <nav className={styles.navGroup}>
          <NavLink
            to="/stt"
            className={({ isActive }) =>
              isActive ? `${styles.navItem} ${styles.active}` : styles.navItem
            }
          >
            <Mic size={18} />
            <span>Speech to Text</span>
          </NavLink>
          <NavLink
            to="/tts"
            className={({ isActive }) =>
              isActive ? `${styles.navItem} ${styles.active}` : styles.navItem
            }
          >
            <Volume2 size={18} />
            <span>Text to Speech</span>
          </NavLink>
        </nav>
      </div>

      <div className={styles.navSection}>
        <h4 className={styles.navSectionTitle}>PIPELINE</h4>
        <nav className={styles.navGroup}>
          <NavLink
            to="/pipeline"
            className={({ isActive }) =>
              isActive ? `${styles.navItem} ${styles.active}` : styles.navItem
            }
          >
            <Settings2 size={18} />
            <span>STT-LLM-TTS</span>
          </NavLink>
          <NavLink
            to="/conversation"
            className={({ isActive }) =>
              isActive ? `${styles.navItem} ${styles.active}` : styles.navItem
            }
          >
            <MessageSquare size={18} />
            <span>Conversation</span>
          </NavLink>
        </nav>
      </div>

      <div style={{ flexGrow: 1 }}></div>

      <div className={styles.navSection}>
        <h4 className={styles.navSectionTitle}>SYSTEM</h4>
        <div className={styles.navItem}>
          <ShieldAlert size={18} />
          <span>API Key Loaded</span>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
