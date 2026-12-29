'use client'
import { toast as sonner, type ExternalToast } from 'sonner'
import { useCRMStore } from '@/lib/store'
type Kind = 'success' | 'info' | 'warning' | 'error'
function notice(kind: Kind, open?: () => void) {
    return (message: Parameters<typeof sonner.success>[0], options?: ExternalToast) => {
        const source = useCRMStore.getState()
        if (typeof message !== 'string' || options?.action) return sonner[kind](message, options)
        const id = sonner[kind](
            <button
                type="button"
                className="block w-full text-start cursor-pointer hover:underline after:absolute after:inset-0"
                onClick={() => {
                    sonner.dismiss(id)
                    const state = useCRMStore.getState()
                    if (!state.isAuthenticated || state.currentUser?.id !== source.currentUser?.id) return
                    if (open) {
                        open()
                        return
                    }
                    if (source.activeView === 'lead-detail' && source.selectedLeadId)
                        state.setSelectedLeadId(source.selectedLeadId)
                    if (state.activeView !== source.activeView) state.setActiveView(source.activeView)
                }}
            >
                {message}
            </button>,
            options,
        )
        return id
    }
}
export const toast = Object.assign((...args: Parameters<typeof sonner>) => sonner(...args), {
    success: notice('success'),
    error: notice('error'),
    info: notice('info'),
    warning: notice('warning'),
    promise: sonner.promise,
    dismiss: sonner.dismiss,
    task: (message: string, id: string) =>
        notice('success', () => useCRMStore.getState().setActiveView('calendar', id))(message),
    lead: (message: string, id: string, interaction?: string) =>
        notice('success', () => {
            if (!id) return
            const s = useCRMStore.getState()
            s.setSelectedLeadId(id)
            s.setActiveView('lead-detail', interaction)
        })(message),
})
