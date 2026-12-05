import { Icon } from '../Icons'
import { SectionCard } from './SectionCard'

export function RecentNotesCard({ notes, onNavigate }) {
  return (
    <SectionCard
      title="Recent Notes"
      subtitle="Your latest study summaries and cheat sheets"
      action={
        <button
          type="button"
          className="text-link-btn"
          onClick={() => onNavigate('my-notes')}
        >
          Open notes
          <Icon name="arrowRight" size={14} />
        </button>
      }
    >
      {notes.length === 0 ? (
        <p className="empty-state">No notes match your search.</p>
      ) : (
        <ul className="notes-list">
          {notes.map((note) => (
            <li key={note.id} className="note-item">
              <div className="note-icon">
                <Icon name="note" size={16} />
              </div>
              <div className="note-body">
                <div className="note-top">
                  <h3 className="note-title">{note.title}</h3>
                  <span className="note-updated">{note.updated}</span>
                </div>
                <span className="note-subject">{note.subject}</span>
                <p className="note-preview">{note.preview}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}
