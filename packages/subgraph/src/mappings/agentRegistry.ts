import { BigInt, Bytes } from '@graphprotocol/graph-ts';
import { Agent } from '../../generated/schema';
import {
  AgentCreated,
  AgentMetadataUpdated,
} from '../../generated/AgentRegistry/AgentRegistry';

export function handleAgentCreated(event: AgentCreated): void {
  const fingerprint = event.params.fingerprint;
  const id = fingerprint;

  let agent = new Agent(id);
  agent.fingerprint = fingerprint;
  agent.ownerDID = event.params.ownerDID;
  agent.tbaAddress = event.params.tbaAddress;
  agent.tokenId = event.params.tokenId;
  agent.metadataURI = '';
  agent.state = 0; // Active
  agent.reputationScore = BigInt.fromI32(0);
  agent.createdAt = event.block.timestamp;
  agent.lastActivity = event.block.timestamp;
  agent.interactionCount = BigInt.fromI32(0);
  agent.save();
}

export function handleAgentMetadataUpdated(event: AgentMetadataUpdated): void {
  const id = event.params.fingerprint;
  let agent = Agent.load(id);
  if (agent) {
    agent.metadataURI = event.params.newURI;
    agent.save();
  }
}
