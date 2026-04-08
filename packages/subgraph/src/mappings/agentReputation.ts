import { BigInt, Bytes } from '@graphprotocol/graph-ts';
import { Agent, ScoreUpdate } from '../../generated/schema';
import { ScoreUpdated } from '../../generated/AgentReputation/AgentReputation';

export function handleScoreUpdated(event: ScoreUpdated): void {
  const id = event.transaction.hash.concatI32(event.logIndex.toI32());

  let update = new ScoreUpdate(id);
  update.agent = event.params.fingerprint;
  update.newScore = event.params.newScore;
  update.metricId = event.params.metricId;
  update.timestamp = event.block.timestamp;
  update.blockNumber = event.block.number;
  update.save();

  // Update agent reputation score
  let agent = Agent.load(event.params.fingerprint);
  if (agent) {
    agent.reputationScore = event.params.newScore;
    agent.save();
  }
}
