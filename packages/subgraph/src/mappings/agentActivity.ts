import { BigInt, Bytes, ethereum } from '@graphprotocol/graph-ts';
import { Agent, Interaction, Authentication } from '../../generated/schema';
import {
  AgentInteraction as AgentInteractionEvent,
  AgentAuthentication as AgentAuthenticationEvent,
} from '../../generated/AgentActivity/AgentActivity';

export function handleAgentInteraction(event: AgentInteractionEvent): void {
  const id = event.transaction.hash.concatI32(event.logIndex.toI32());

  let interaction = new Interaction(id);
  interaction.fromAgent = event.params.fromAgent;
  interaction.toAgent = event.params.toAgent;
  interaction.interactionHash = event.params.interactionHash;
  interaction.timestamp = event.params.timestamp;
  interaction.blockNumber = event.block.number;
  interaction.transactionHash = event.transaction.hash;
  interaction.save();

  // Update from agent
  let fromAgent = Agent.load(event.params.fromAgent);
  if (fromAgent) {
    fromAgent.lastActivity = event.block.timestamp;
    fromAgent.interactionCount = fromAgent.interactionCount.plus(BigInt.fromI32(1));
    fromAgent.save();
  }

  // Update to agent
  let toAgent = Agent.load(event.params.toAgent);
  if (toAgent) {
    toAgent.lastActivity = event.block.timestamp;
    toAgent.save();
  }
}

export function handleAgentAuthentication(event: AgentAuthenticationEvent): void {
  const id = event.transaction.hash.concatI32(event.logIndex.toI32());

  let auth = new Authentication(id);
  auth.agent = event.params.agent;
  auth.serviceDID = event.params.serviceDID;
  auth.scope = event.params.scope;
  auth.timestamp = event.params.timestamp;
  auth.blockNumber = event.block.number;
  auth.save();

  // Update agent lastActivity
  let agent = Agent.load(event.params.agent);
  if (agent) {
    agent.lastActivity = event.block.timestamp;
    agent.save();
  }
}
