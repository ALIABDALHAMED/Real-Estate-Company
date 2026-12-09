import { PhasePlaceholder } from "@/components/shared/phase-placeholder";

export default function TasksPage() {
  return (
    <PhasePlaceholder
      section="tasks"
      title="Tasks"
      subtitle="Team and personal follow-up tasks"
      phaseLabel="Scheduled for Phase 4"
      description="Task assignment, filtering, and computed overdue tracking will be built in Phase 4."
    />
  );
}
