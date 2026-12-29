'use client'

import { useState } from 'react'
import { Trash2, Loader2 } from 'lucide-react'
import { toast } from './crm-toast'
import { Button } from '@/components/ui/button'
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from '@/components/ui/alert-dialog'
import { useCRMStore } from '@/lib/store'

export function NoteDeleteButton({note,onDeleted}:{note:{id:string;interaction_type:string;content:string};onDeleted:(id:string)=>void}) {
    const user = useCRMStore(state=>state.currentUser)
    const [open,setOpen] = useState(false)
    const [deleting,setDeleting] = useState(false)
    if (note.interaction_type !== 'NOTE' || !user || !['ADMIN','SALES_MANAGER','DEPT_MANAGER'].includes(user.role)) return null
    const remove = async () => {
        if (deleting) return
        setDeleting(true)
        try {
            const response = await fetch(`/api/interactions/${note.id}`,{method:'DELETE'})
            if (!response.ok) {const result=await response.json();throw new Error(result.error || 'حذف یادداشت ناموفق بود')}
            setOpen(false)
            onDeleted(note.id)
            toast.success('یادداشت حذف شد')
        } catch(error) {toast.error(error instanceof Error ? error.message : 'حذف یادداشت ناموفق بود')}
        finally {setDeleting(false)}
    }
    return <><Button type="button" size="sm" variant="ghost" onClick={()=>setOpen(true)} className="shrink-0 gap-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label="حذف یادداشت"><Trash2 className="size-3.5" />حذف</Button><AlertDialog open={open} onOpenChange={value=>{if(!deleting)setOpen(value)}}><AlertDialogContent dir="rtl"><AlertDialogHeader className="text-right"><AlertDialogTitle>این یادداشت حذف شود؟</AlertDialogTitle><AlertDialogDescription>یادداشت از تاریخچهٔ لید حذف می‌شود و قابل بازگردانی نیست.</AlertDialogDescription></AlertDialogHeader><p className="max-h-32 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border bg-muted/40 p-3 text-sm leading-6">{note.content}</p><AlertDialogFooter className="gap-2"><Button variant="destructive" disabled={deleting} onClick={remove}>{deleting && <Loader2 className="size-4 animate-spin" />}{deleting?'در حال حذف…':'حذف یادداشت'}</Button><AlertDialogCancel disabled={deleting}>انصراف</AlertDialogCancel></AlertDialogFooter></AlertDialogContent></AlertDialog></>
}
