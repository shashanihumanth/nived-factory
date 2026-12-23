/** The package's browser half. Each component's part does nothing while that component is off, because its host data is missing. */
import { apply as applyDashboard, type ClientContext as DashboardContext } from '../dashboard/client/index.tsx'
import { apply as applyMemory, type ClientContext as MemoryContext } from '../memory/client/index.tsx'
import { apply as applySuggestion, type ClientContext as SuggestionContext } from './suggestion.tsx'

export const inject = ['slots', 'uiWorkspace']

export function apply(ctx: DashboardContext & MemoryContext & SuggestionContext): void {
  applyDashboard(ctx)
  applyMemory(ctx)
  applySuggestion(ctx)
}
