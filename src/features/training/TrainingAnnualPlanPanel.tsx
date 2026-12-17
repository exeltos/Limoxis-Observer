import { ChevronLeft,ChevronRight,Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../design-system/Button'
import { IconButton } from '../../design-system/IconButton'
import { MONTHS, annualTrainingPlan } from './trainingAnnualPlan'
import type { ReactNode } from 'react'

type AnnualPlan = ReturnType<typeof annualTrainingPlan>
type PlanNeed = AnnualPlan['needs'][number]
import './trainingAnnualPlan.css'
import { lastRecordClass } from '../../core/navigation/lastRecord'
import { hospitalToday } from '../../core/dates/hospitalDate'

export const planStateText=(state: string,en: boolean)=>({done:en?'Completed':'Ολοκληρώθηκε',running:en?'In progress':'Σε εξέλιξη',planned:en?'Planned':'Προγραμματισμένο',overdue:en?'Overdue':'Εκπρόθεσμο'} as Record<string, string>)[state]||state

const pad=(n: number)=>String(n).padStart(2,'0')
const monthEnd=(year: number,month: number)=>`${year}-${pad(month+1)}-${pad(new Date(year,month+1,0).getDate())}`

// A programme is marked once, in the month it is due (not as a bar from its start to its end).
// Two views of Training share this panel: "Annual plan" (programmes month by
// month for one year) and "Retraining" (what the competence requirements call
// for, with what is still not scheduled). The page owns the year and the plan,
// so its Download button sits in the page header.
export function TrainingAnnualPlanPanel({plan,year,onYearChange,language,canManage,section='programmes'}: {plan: AnnualPlan,year: number,onYearChange: (year: number)=>void,language: string,canManage: boolean,section?: string,onShowRetraining?: ()=>void}){
 const en=language==='en'
 const navigate=useNavigate()
 const months=MONTHS[en?'en':'el']
 const today=hospitalToday()
 const currentMonth=today.slice(0,4)===String(year)?Number(today.slice(5,7))-1:-1
 const {rows,needs}=plan

 function schedule(need: PlanNeed){
  const first=Math.max(need.months.findIndex(n=>n>0),currentMonth,0)
  const thisMonthEnd=monthEnd(Number(today.slice(0,4)),Number(today.slice(5,7))-1)
  const dueDate=[monthEnd(year,first),thisMonthEnd].sort()[1]
  navigate('/training/new',{state:{trainingDraft:{title:need.requirement.title,audience:[...(need.requirement.positions||[]),...(need.requirement.professions||[]),...(need.requirement.departments||[])].join(' · '),dueDate,startDate:[today,`${dueDate.slice(0,8)}01`].sort()[1]}}})
 }

 const retraining=section==='retraining'

 // Planned against done, and the months so far with no programme at all (a future year has none «so far»).
 const count=(state: string)=>rows.filter(r=>r.state===state).length
 const lastMonth=today.slice(0,4)===String(year)?currentMonth:today.slice(0,4)>String(year)?11:-1
 const emptyMonths=months.filter((_,m)=>m<=lastMonth&&!rows.some(r=>r.months.includes(m)))
 const summaryText=[
  en?`${rows.length} programmes`:`${rows.length} προγράμματα`,
  en?`${count('done')} completed`:`${count('done')} ολοκληρώθηκαν`,
  count('running')?(en?`${count('running')} in progress`:`${count('running')} σε εξέλιξη`):'',
  count('planned')?(en?`${count('planned')} planned`:`${count('planned')} προγραμματισμένα`):'',
  count('overdue')?(en?`${count('overdue')} overdue`:`${count('overdue')} εκπρόθεσμα`):'',
  emptyMonths.length?`${en?'No training in':'Χωρίς εκπαίδευση'}: ${emptyMonths.join(', ')}`:'',
 ].filter(Boolean).join(' · ')
 const monthCells=(row: unknown,render: (month: number)=>ReactNode)=>months.map((_,m)=><td key={m} className={`training-plan-month${m===currentMonth?' current':''}`}>{render(m)}</td>)

 return <div className="training-plan">
  <div className="training-plan-toolbar">
   <div className="training-plan-year">
    <IconButton label={en?'Previous year':'Προηγούμενο έτος'} onClick={()=>onYearChange(year-1)}><ChevronLeft size={16}/></IconButton>
    <strong>{year}</strong>
    <IconButton label={en?'Next year':'Επόμενο έτος'} onClick={()=>onYearChange(year+1)}><ChevronRight size={16}/></IconButton>
   </div>
   {!retraining&&rows.length>0&&<p className="training-plan-summary">{summaryText}</p>}
  </div>
  <div className="scroll-table">
   <table className="data-table sticky-table training-plan-table">
    <thead><tr><th>{retraining?(en?'Competence requirement':'Απαίτηση επάρκειας'):(en?'Programme':'Πρόγραμμα')}</th>{months.map((label,m)=><th key={label} className={`training-plan-month${m===currentMonth?' current':''}`}>{label}</th>)}<th>{en?'Status':'Κατάσταση'}</th></tr></thead>
    <tbody>
     {!retraining&&rows.map(row=><tr key={row.program.id} className={`training-plan-row ${lastRecordClass(`/training/${row.program.id}`)}`.trim()} onClick={()=>navigate(`/training/${row.program.id}`)}>
      <td><strong>{row.program.title}</strong><small>{[row.program.audience,row.participants?`${row.completed}/${row.participants} ${en?'completed':'ολοκλήρωσαν'}`:''].filter(Boolean).join(' · ')}</small></td>
      {monthCells(row,m=>row.months[row.months.length-1]===m&&<span className={`training-plan-bar ${row.state} first last`}/>)}
      <td><span className={`training-plan-state ${row.state}`}>{planStateText(row.state,en)}</span></td>
     </tr>)}
     {!retraining&&!rows.length&&<tr><td colSpan={14} className="training-plan-empty">{en?`No programmes in ${year}.`:`Δεν υπάρχουν προγράμματα για το ${year}.`}</td></tr>}
     {retraining&&needs.map(need=><tr key={need.requirement.id} className={need.uncovered?'training-plan-need uncovered':'training-plan-need'}>
      <td><strong>{need.requirement.title}</strong><small>{need.scheduled.length?`${en?'Scheduled':'Προγραμματισμένο'}: ${need.scheduled.map(p=>p.title).join(' · ')}`:(en?'No programme scheduled':'Δεν έχει προγραμματιστεί πρόγραμμα')}</small></td>
      {monthCells(need,m=>need.months[m]>0&&<span className="training-plan-count">{need.months[m]}</span>)}
      <td>{need.uncovered?(canManage?<Button variant="secondary" onClick={()=>schedule(need)}><Plus size={14}/>{en?' Schedule':' Προγραμματισμός'}</Button>:<span className="training-plan-state overdue">{en?'Not scheduled':'Χωρίς πρόγραμμα'}</span>):<span className="training-plan-state planned">{en?'Scheduled':'Προγραμματισμένη'}</span>}</td>
     </tr>)}
     {retraining&&!needs.length&&<tr><td colSpan={14} className="training-plan-empty">{en?`No retraining is due in ${year}.`:`Δεν απαιτείται επανεκπαίδευση για το ${year}.`}</td></tr>}
    </tbody>
   </table>
  </div>
  <p className="training-plan-note">{retraining?(en?'People per month whose training required by the Competence tab expires that month; missing or expired training counts in the current month.':'Άτομα ανά μήνα που λήγει η εκπαίδευση που απαιτεί η καρτέλα Επάρκεια· όσοι δεν την έχουν ή έχει λήξει μετρώνται στον τρέχοντα μήνα.'):(en?'Each programme is marked in the month it is due.':'Κάθε πρόγραμμα σημειώνεται στον μήνα της προθεσμίας του.')}</p>
 </div>
}
