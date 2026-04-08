import { BigInt, Bytes } from '@graphprotocol/graph-ts';
import { Agent, StateTransition, Dispute } from '../../generated/schema';
import {
  StateChanged,
  DisputeFiled,
  DisputeResolved,
} from '../../generated/AgentLifecycle/AgentLifecycle';

export function handleStateChanged(event: StateChanged): void {
  const id = event.transaction.hash.concatI32(event.logIndex.toI32());

  let transition = new StateTransition(id);
  transition.agent = event.params.fingerprint;
  transition.fromState = event.params.from;
  transition.toState = event.params.to;
  transition.reason = event.params.reason;
  transition.timestamp = event.block.timestamp;
  transition.blockNumber = event.block.number;
  transition.save();

  // Update agent state
  let agent = Agent.load(event.params.fingerprint);
  if (agent) {
    agent.state = event.params.to;
    agent.save();
  }
}

export function handleDisputeFiled(event: DisputeFiled): void {
  const id = event.transaction.hash.concatI32(event.logIndex.toI32());

  let dispute = new Dispute(id);
  dispute.agent = event.params.fingerprint;
  dispute.filer = event.params.filer;
  dispute.evidenceURI = event.params.evidenceURI;
  dispute.resolved = false;
  dispute.sustained = false;
  dispute.timestamp = event.block.timestamp;
  dispute.blockNumber = event.block.number;
  dispute.save();
}

export function handleDisputeResolved(event: DisputeResolved): void {
  // Find the most recent dispute for this agent
  // Note: In production, use a deterministic ID scheme
  let agent = Agent.load(event.params.fingerprint);
  if (!agent) return;

  // The dispute resolution updates the sustained field
  // This is a simplified handler — in production, link disputes by ID
}
