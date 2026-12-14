import { createRoot } from 'react-dom/client'
import data from './data.json'
import { Dashboard } from './Dashboard'
import type { Dataset, Observation } from './model'
import './dashboard.css'

const dataset: Dataset = { sessions: data.sessions, observations: data.observations as Observation[] }
createRoot(document.getElementById('root')!).render(<Dashboard dataset={dataset} />)
