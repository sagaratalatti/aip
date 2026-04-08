import 'lifecycle.dart';
import 'reputation.dart';

/// Model configuration for an AI agent.
class ModelConfig {
  ModelConfig({
    required this.modelName,
    required this.modelVersion,
    required this.provider,
    required this.capabilities,
    this.parameters,
  });

  factory ModelConfig.fromJson(Map<String, dynamic> json) {
    return ModelConfig(
      modelName: json['modelName'] as String,
      modelVersion: json['modelVersion'] as String,
      provider: json['provider'] as String,
      capabilities: (json['capabilities'] as List<dynamic>)
          .map((e) => e as String)
          .toList(),
      parameters: json['parameters'] as Map<String, dynamic>?,
    );
  }

  final String modelName;
  final String modelVersion;
  final String provider;
  final List<String> capabilities;
  final Map<String, dynamic>? parameters;

  Map<String, dynamic> toJson() {
    return {
      'modelName': modelName,
      'modelVersion': modelVersion,
      'provider': provider,
      'capabilities': capabilities,
      if (parameters != null) 'parameters': parameters,
    };
  }
}

/// Agent metadata (off-chain).
class AgentMetadata {
  AgentMetadata({
    required this.name,
    required this.description,
    required this.soulMd,
    required this.identityMd,
    required this.modelConfig,
    this.image,
  });

  factory AgentMetadata.fromJson(Map<String, dynamic> json) {
    return AgentMetadata(
      name: json['name'] as String,
      description: json['description'] as String,
      soulMd: json['soulMd'] as String,
      identityMd: json['identityMd'] as String,
      modelConfig:
          ModelConfig.fromJson(json['modelConfig'] as Map<String, dynamic>),
      image: json['image'] as String?,
    );
  }

  final String name;
  final String description;
  final String soulMd;
  final String identityMd;
  final ModelConfig modelConfig;
  final String? image;

  Map<String, dynamic> toJson() {
    return {
      'name': name,
      'description': description,
      'soulMd': soulMd,
      'identityMd': identityMd,
      'modelConfig': modelConfig.toJson(),
      if (image != null) 'image': image,
    };
  }
}

/// On-chain agent identity.
class AgentIdentity {
  AgentIdentity({
    required this.fingerprint,
    required this.ownerDID,
    required this.tbaAddress,
    required this.tokenId,
    required this.metadataURI,
    required this.createdAt,
    required this.state,
    required this.soulHash,
    required this.identityHash,
    required this.modelConfig,
  });

  factory AgentIdentity.fromJson(Map<String, dynamic> json) {
    return AgentIdentity(
      fingerprint: json['fingerprint'] as String,
      ownerDID: json['ownerDID'] as String,
      tbaAddress: json['tbaAddress'] as String,
      tokenId: BigInt.parse(json['tokenId'].toString()),
      metadataURI: json['metadataURI'] as String,
      createdAt: json['createdAt'] as int,
      state: LifecycleState.fromValue(json['state']),
      soulHash: json['soulHash'] as String,
      identityHash: json['identityHash'] as String,
      modelConfig: json['modelConfig'] as String,
    );
  }

  final String fingerprint;
  final String ownerDID;
  final String tbaAddress;
  final BigInt tokenId;
  final String metadataURI;
  final int createdAt;
  final LifecycleState state;
  final String soulHash;
  final String identityHash;
  final String modelConfig; // hex hash on-chain

  Map<String, dynamic> toJson() {
    return {
      'fingerprint': fingerprint,
      'ownerDID': ownerDID,
      'tbaAddress': tbaAddress,
      'tokenId': tokenId.toString(),
      'metadataURI': metadataURI,
      'createdAt': createdAt,
      'state': state.value,
      'soulHash': soulHash,
      'identityHash': identityHash,
      'modelConfig': modelConfig,
    };
  }
}

/// Input for creating a new agent.
class CreateAgentInput {
  CreateAgentInput({
    required this.soulMd,
    required this.identityMd,
    required this.modelConfig,
    required this.ownerDID,
    this.name,
    this.description,
  });

  final String soulMd;
  final String identityMd;
  final ModelConfig modelConfig;
  final String ownerDID;
  final String? name;
  final String? description;

  Map<String, dynamic> toJson() {
    return {
      'soulMd': soulMd,
      'identityMd': identityMd,
      'modelConfig': modelConfig.toJson(),
      'ownerDID': ownerDID,
      if (name != null) 'name': name,
      if (description != null) 'description': description,
    };
  }
}

/// Full agent details (identity + optional metadata/reputation).
class AgentDetails {
  AgentDetails({
    required this.fingerprint,
    required this.ownerDID,
    required this.tbaAddress,
    required this.tokenId,
    required this.metadataURI,
    required this.createdAt,
    required this.state,
    required this.soulHash,
    required this.identityHash,
    required this.modelConfigHash,
    this.metadata,
    this.reputation,
  });

  factory AgentDetails.fromJson(Map<String, dynamic> json) {
    return AgentDetails(
      fingerprint: json['fingerprint'] as String,
      ownerDID: json['ownerDID'] as String,
      tbaAddress: json['tbaAddress'] as String? ?? '',
      tokenId: BigInt.parse((json['tokenId'] ?? '0').toString()),
      metadataURI: json['metadataURI'] as String? ?? '',
      createdAt: json['createdAt'] as int? ?? 0,
      state: LifecycleState.fromValue(json['state'] ?? 0),
      soulHash: json['soulHash'] as String? ?? '',
      identityHash: json['identityHash'] as String? ?? '',
      modelConfigHash: json['modelConfig'] as String? ?? '',
      metadata: json['metadata'] != null
          ? AgentMetadata.fromJson(json['metadata'] as Map<String, dynamic>)
          : null,
      reputation: json['reputation'] != null
          ? ReputationScore.fromJson(
              json['reputation'] as Map<String, dynamic>,
            )
          : null,
    );
  }

  final String fingerprint;
  final String ownerDID;
  final String tbaAddress;
  final BigInt tokenId;
  final String metadataURI;
  final int createdAt;
  final LifecycleState state;
  final String soulHash;
  final String identityHash;
  final String modelConfigHash;
  final AgentMetadata? metadata;
  final ReputationScore? reputation;

  Map<String, dynamic> toJson() {
    return {
      'fingerprint': fingerprint,
      'ownerDID': ownerDID,
      'tbaAddress': tbaAddress,
      'tokenId': tokenId.toString(),
      'metadataURI': metadataURI,
      'createdAt': createdAt,
      'state': state.value,
      'soulHash': soulHash,
      'identityHash': identityHash,
      'modelConfig': modelConfigHash,
      if (metadata != null) 'metadata': metadata!.toJson(),
      if (reputation != null) 'reputation': reputation!.toJson(),
    };
  }
}
