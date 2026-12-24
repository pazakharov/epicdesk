export interface UserActor {
  kind: 'user';
  userId: string;
  email: string;
}

export interface AgentActor {
  kind: 'agent';
  agentId: string;
  tokenId: string;
  ownerUserId: string;
  extraPermission: boolean;
  projectIds: string[];
}

export type Actor = UserActor | AgentActor;
