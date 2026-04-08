'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { createAgent } from '@/lib/api';
import { CheckCircle2 } from 'lucide-react';

type Step = 'identity' | 'model' | 'review';

export default function CreateAgentPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('identity');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Form state
  const [ownerDID, setOwnerDID] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [soulMd, setSoulMd] = useState('');
  const [identityMd, setIdentityMd] = useState('');
  const [modelName, setModelName] = useState('');
  const [modelVersion, setModelVersion] = useState('');
  const [provider, setProvider] = useState('');
  const [capabilities, setCapabilities] = useState('');

  const steps: { key: Step; label: string }[] = [
    { key: 'identity', label: 'Identity' },
    { key: 'model', label: 'Model Config' },
    { key: 'review', label: 'Review & Create' },
  ];

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setError('');
    try {
      const agent = await createAgent({
        ownerDID,
        name: name || undefined,
        description: description || undefined,
        soulMd,
        identityMd,
        modelConfig: {
          modelName,
          modelVersion,
          provider,
          capabilities: capabilities.split(',').map((c) => c.trim()).filter(Boolean),
        },
      });
      router.push(`/agents/${agent.fingerprint}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create agent');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <h1 className="text-2xl font-bold text-white">Create Agent</h1>

      {/* Step indicator */}
      <div className="flex items-center gap-4">
        {steps.map(({ key, label }, i) => {
          const isActive = key === step;
          const isDone = steps.findIndex((s) => s.key === step) > i;
          return (
            <div key={key} className="flex items-center gap-2">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium ${
                  isDone
                    ? 'bg-green-600 text-white'
                    : isActive
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-800 text-gray-500'
                }`}
              >
                {isDone ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
              </div>
              <span className={`text-sm ${isActive ? 'text-white' : 'text-gray-500'}`}>
                {label}
              </span>
              {i < steps.length - 1 && <div className="h-px w-8 bg-gray-800" />}
            </div>
          );
        })}
      </div>

      {/* Step 1: Identity */}
      {step === 'identity' && (
        <Card>
          <CardHeader>
            <CardTitle>Agent Identity</CardTitle>
          </CardHeader>
          <div className="space-y-4">
            <Input
              id="ownerDID"
              label="Owner DID"
              placeholder="did:ethr:0x... or did:key:..."
              value={ownerDID}
              onChange={(e) => setOwnerDID(e.target.value)}
            />
            <Input
              id="name"
              label="Agent Name (optional)"
              placeholder="My AI Agent"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              id="description"
              label="Description (optional)"
              placeholder="A brief description of your agent"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <div>
              <label htmlFor="soulMd" className="mb-1 block text-sm font-medium text-gray-300">
                Soul Document (Markdown)
              </label>
              <textarea
                id="soulMd"
                rows={4}
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-sm text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="# Agent Soul Document&#10;&#10;Describe the agent's purpose, values, and behavioral guidelines..."
                value={soulMd}
                onChange={(e) => setSoulMd(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="identityMd" className="mb-1 block text-sm font-medium text-gray-300">
                Identity Document (Markdown)
              </label>
              <textarea
                id="identityMd"
                rows={4}
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-sm text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="# Agent Identity&#10;&#10;Describe the agent's identity and capabilities..."
                value={identityMd}
                onChange={(e) => setIdentityMd(e.target.value)}
              />
            </div>
            <div className="flex justify-end">
              <Button
                onClick={() => setStep('model')}
                disabled={!ownerDID || !soulMd || !identityMd}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Step 2: Model Config */}
      {step === 'model' && (
        <Card>
          <CardHeader>
            <CardTitle>Model Configuration</CardTitle>
          </CardHeader>
          <div className="space-y-4">
            <Input
              id="modelName"
              label="Model Name"
              placeholder="gpt-4, claude-opus-4-6, llama-3..."
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
            />
            <Input
              id="modelVersion"
              label="Model Version"
              placeholder="1.0.0"
              value={modelVersion}
              onChange={(e) => setModelVersion(e.target.value)}
            />
            <Input
              id="provider"
              label="Provider"
              placeholder="openai, anthropic, meta..."
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
            />
            <Input
              id="capabilities"
              label="Capabilities (comma-separated)"
              placeholder="text-generation, code-generation, tool-use"
              value={capabilities}
              onChange={(e) => setCapabilities(e.target.value)}
            />
            <div className="flex justify-between">
              <Button variant="ghost" onClick={() => setStep('identity')}>
                Back
              </Button>
              <Button
                onClick={() => setStep('review')}
                disabled={!modelName || !modelVersion || !provider}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Step 3: Review */}
      {step === 'review' && (
        <Card>
          <CardHeader>
            <CardTitle>Review & Create</CardTitle>
          </CardHeader>
          <div className="space-y-4">
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-gray-500">Owner DID</dt>
                <dd className="font-mono text-gray-300">{ownerDID}</dd>
              </div>
              {name && (
                <div className="flex justify-between">
                  <dt className="text-gray-500">Name</dt>
                  <dd className="text-gray-300">{name}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-gray-500">Model</dt>
                <dd className="text-gray-300">
                  {provider}/{modelName} v{modelVersion}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Capabilities</dt>
                <dd className="text-gray-300">{capabilities || 'None'}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Soul Document</dt>
                <dd className="mt-1 rounded bg-gray-800 p-2 text-xs text-gray-400">
                  {soulMd.slice(0, 200)}{soulMd.length > 200 ? '...' : ''}
                </dd>
              </div>
            </dl>

            {error && (
              <div className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400">{error}</div>
            )}

            <div className="flex justify-between">
              <Button variant="ghost" onClick={() => setStep('model')}>
                Back
              </Button>
              <Button onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Spinner className="mr-2 h-4 w-4" />
                    Creating...
                  </>
                ) : (
                  'Create Agent'
                )}
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
