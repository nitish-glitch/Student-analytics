import { Icon } from '../Icons'
import { SectionCard } from './SectionCard'

export function AiRecommendationsCard({ recommendations, onNavigate }) {
  return (
    <SectionCard
      title="AI Recommendations"
      subtitle="Sample study suggestions (Gemini & ML integration planned next)"
      action={
        <span className="badge badge-purple">
          <Icon name="sparkles" size={13} />
          Preview
        </span>
      }
    >
      {recommendations.length === 0 ? (
        <p className="empty-state">No recommendations match your search.</p>
      ) : (
        <div className="recommendation-list">
          {recommendations.map((rec) => (
            <article key={rec.id} className="recommendation-item">
              <span className="badge badge-purple">{rec.badge}</span>
              <h3 className="recommendation-title">{rec.title}</h3>
              <p className="recommendation-reason">{rec.reason}</p>
              <button
                type="button"
                className="text-link-btn"
                onClick={() => onNavigate(rec.targetNav)}
              >
                <span>{rec.actionLabel}</span>
                <Icon name="arrowRight" size={14} />
              </button>
            </article>
          ))}
        </div>
      )}
    </SectionCard>
  )
}
