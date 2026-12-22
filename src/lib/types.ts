export type Kind =
  | 'project' | 'pagecount' | 'pages' | 'feature' | 'text' | 'photos' | 'deadline' | 'date'
  | 'budget' | 'domain' | 'style' | 'approver' | 'done' | 'contact' | 'payprovider' | 'vague';

/** Something a reader proposes for the brief, with the words it rests on. */
export interface Proposal {
  kind: Kind;
  label: string;
  quote: string;
  feature?: string;
  source: 'rules' | 'ai';
}

/** A proposal that passed the Proof Gate. */
export interface Point extends Proposal {
  id: string;
  start: number;
  end: number;
  status: 'confirmed' | 'unclear';
  vague?: string;      // vague key, when the status is unclear because of a vague word
  vagueWord?: string;
}

/** A proposal the Proof Gate refused. */
export interface Blocked {
  id: string;
  claim: string;
  quote?: string;
  reason: string;
  question: string;
  source: 'assumption' | 'ai';
}

export type DecisionKey =
  | 'deadline' | 'pagelist' | 'features' | 'text' | 'photos' | 'contact' | 'payment'
  | 'style' | 'budget' | 'domain' | 'approver' | 'done';

export interface Decision {
  key: DecisionKey;
  label: string;
  status: 'confirmed' | 'unclear' | 'missing';
  detail: string;
  pointIds: string[];
  question: string;
  vague?: string;
  vagueWord?: string;
}

export interface Deliverable {
  id: string;
  label: string;
  needs: DecisionKey[];
  waiting: DecisionKey[];
  pointId?: string;
}

export interface Question {
  id: string;
  text: string;
  decision?: DecisionKey;
  unlocks: number;
  source: 'decision' | 'blocked' | 'vague';
}

export interface Analysis {
  request: string;
  points: Point[];
  blocked: Blocked[];
  decisions: Decision[];
  deliverables: Deliverable[];
  questions: Question[];
}
