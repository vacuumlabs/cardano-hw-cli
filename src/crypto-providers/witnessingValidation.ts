import {CertificateType, Uint, VoterType} from 'cardano-hw-interop-lib'
import {Errors} from '../errors'
import {HwSigningData} from '../command-parser/argTypes'
import {
  SigningMode,
  SubTxSigningParameters,
  TxSigningParameters,
} from './cryptoProvider'
import {AnyTxBody, classifyPath, filterSigningFiles, PathTypes} from './util'

const {getShelleyAddressNetworkId} = require('cardano-crypto.js')

const _countWitnessableItemsForOrdinaryMode = (body: AnyTxBody) => {
  let numDRepItems = 0
  let numCommitteeColdItems = 0
  let numCommitteeHotItems = 0
  let numPoolColdItems = 0

  body.certificates?.items.forEach((cert) => {
    switch (cert.type) {
      case CertificateType.POOL_RETIREMENT:
        numPoolColdItems += 1
        break

      case CertificateType.DREP_REGISTRATION:
      case CertificateType.DREP_DEREGISTRATION:
      case CertificateType.DREP_UPDATE:
        numDRepItems += 1
        break

      case CertificateType.AUTHORIZE_COMMITTEE_HOT:
      case CertificateType.RESIGN_COMMITTEE_COLD:
        numCommitteeColdItems += 1
        break

      default:
        break
    }
  })

  body.votingProcedures?.forEach((vv) => {
    switch (vv.voter.type) {
      case VoterType.DREP_KEY:
        numDRepItems += 1
        break

      case VoterType.COMMITTEE_KEY:
        numCommitteeHotItems += 1
        break

      case VoterType.STAKE_POOL:
        numPoolColdItems += 1
        break

      default:
        break
    }
  })
  return {
    numDRepItems,
    numCommitteeColdItems,
    numCommitteeHotItems,
    numPoolColdItems,
  }
}

const validateOrdinaryWitnesses = (
  body: AnyTxBody,
  hwSigningFileData: HwSigningData[],
) => {
  const {
    dRepSigningFiles,
    committeeColdSigningFiles,
    committeeHotSigningFiles,
    poolColdSigningFiles,
    mintSigningFiles,
    multisigSigningFiles,
  } = filterSigningFiles(hwSigningFileData)

  const {
    numDRepItems,
    numCommitteeColdItems,
    numCommitteeHotItems,
    numPoolColdItems,
  } = _countWitnessableItemsForOrdinaryMode(body)

  if (numDRepItems === 0 && dRepSigningFiles.length > 0) {
    throw Error(Errors.TooManyDRepSigningFilesError)
  }
  if (numCommitteeColdItems === 0 && committeeColdSigningFiles.length > 0) {
    throw Error(Errors.TooManyCommitteeColdSigningFilesError)
  }
  if (numCommitteeHotItems === 0 && committeeHotSigningFiles.length > 0) {
    throw Error(Errors.TooManyCommitteeHotSigningFilesError)
  }
  if (numPoolColdItems === 0 && poolColdSigningFiles.length > 0) {
    throw Error(Errors.TooManyPoolColdSigningFilesError)
  }
  if (!body.mint?.length && mintSigningFiles.length > 0) {
    throw Error(Errors.TooManyMintSigningFilesError)
  }
  if (multisigSigningFiles.length > 0) {
    throw Error(Errors.TooManyMultisigSigningFilesError)
  }
}

const validatePoolOwnerWitnesses = (
  body: AnyTxBody,
  hwSigningFileData: HwSigningData[],
) => {
  const {
    paymentSigningFiles,
    stakeSigningFiles,
    dRepSigningFiles,
    committeeColdSigningFiles,
    committeeHotSigningFiles,
    poolColdSigningFiles,
    mintSigningFiles,
    multisigSigningFiles,
  } = filterSigningFiles(hwSigningFileData)

  if (paymentSigningFiles.length > 0) {
    throw Error(Errors.TooManyPaymentFilesWithPoolRegError)
  }

  // we need exactly one signing file in order to unambiguously determine the owner to be witnessed
  if (stakeSigningFiles.length === 0) {
    throw Error(Errors.MissingStakeSigningFileError)
  }
  if (stakeSigningFiles.length > 1) {
    throw Error(Errors.TooManyStakeSigningFilesError)
  }

  if (dRepSigningFiles.length > 0) {
    throw Error(Errors.TooManyDRepSigningFilesError)
  }
  if (committeeColdSigningFiles.length > 0) {
    throw Error(Errors.TooManyCommitteeColdSigningFilesError)
  }
  if (committeeHotSigningFiles.length > 0) {
    throw Error(Errors.TooManyCommitteeHotSigningFilesError)
  }
  if (poolColdSigningFiles.length > 0) {
    throw Error(Errors.TooManyPoolColdSigningFilesError)
  }
  if (mintSigningFiles.length > 0) {
    throw Error(Errors.TooManyMintSigningFilesError)
  }
  if (multisigSigningFiles.length > 0) {
    throw Error(Errors.TooManyMultisigSigningFilesError)
  }
}

const validatePoolOperatorWitnesses = (
  body: AnyTxBody,
  hwSigningFileData: HwSigningData[],
) => {
  const {
    stakeSigningFiles,
    dRepSigningFiles,
    committeeColdSigningFiles,
    committeeHotSigningFiles,
    poolColdSigningFiles,
    mintSigningFiles,
    multisigSigningFiles,
  } = filterSigningFiles(hwSigningFileData)

  if (stakeSigningFiles.length > 0) {
    throw Error(Errors.TooManyStakeSigningFilesError)
  }
  if (dRepSigningFiles.length > 0) {
    throw Error(Errors.TooManyDRepSigningFilesError)
  }
  if (committeeColdSigningFiles.length > 0) {
    throw Error(Errors.TooManyCommitteeColdSigningFilesError)
  }
  if (committeeHotSigningFiles.length > 0) {
    throw Error(Errors.TooManyCommitteeHotSigningFilesError)
  }
  if (poolColdSigningFiles.length === 0) {
    throw Error(Errors.MissingPoolColdSigningFileError)
  }
  if (poolColdSigningFiles.length > 1) {
    throw Error(Errors.TooManyPoolColdSigningFilesError)
  }
  if (mintSigningFiles.length > 0) {
    throw Error(Errors.TooManyMintSigningFilesError)
  }
  if (multisigSigningFiles.length > 0) {
    throw Error(Errors.TooManyMultisigSigningFilesError)
  }
}

// The payer witnesses only the payment/fee-paying part of a pool registration or pool retirement
// transaction. The device accepts nothing but ordinary payment key witnesses in these modes
// (_poolPayerWitnessPolicy) and would reject the whole transaction over any other signing file,
// so we report it here instead.
const validatePoolPayerWitnesses = (
  body: AnyTxBody,
  hwSigningFileData: HwSigningData[],
) => {
  const {
    paymentSigningFiles,
    stakeSigningFiles,
    dRepSigningFiles,
    committeeColdSigningFiles,
    committeeHotSigningFiles,
    poolColdSigningFiles,
    mintSigningFiles,
    multisigSigningFiles,
  } = filterSigningFiles(hwSigningFileData)

  if (paymentSigningFiles.length === 0) {
    throw Error(Errors.MissingPaymentSigningFileError)
  }
  if (stakeSigningFiles.length > 0) {
    throw Error(Errors.TooManyStakeSigningFilesError)
  }
  if (dRepSigningFiles.length > 0) {
    throw Error(Errors.TooManyDRepSigningFilesError)
  }
  if (committeeColdSigningFiles.length > 0) {
    throw Error(Errors.TooManyCommitteeColdSigningFilesError)
  }
  if (committeeHotSigningFiles.length > 0) {
    throw Error(Errors.TooManyCommitteeHotSigningFilesError)
  }
  if (poolColdSigningFiles.length > 0) {
    throw Error(Errors.TooManyPoolColdSigningFilesError)
  }
  if (mintSigningFiles.length > 0) {
    throw Error(Errors.TooManyMintSigningFilesError)
  }
  if (multisigSigningFiles.length > 0) {
    throw Error(Errors.TooManyMultisigSigningFilesError)
  }
  // Every signing file path is sent to the device as a witness, so the files must be payment
  // keys (Byron or Shelley). Account and CIP-36 vote key files pass the checks above.
  const isPaymentKeyPath = (pathType: PathTypes) =>
    pathType === PathTypes.PATH_WALLET_SPENDING_KEY_BYRON ||
    pathType === PathTypes.PATH_WALLET_SPENDING_KEY_SHELLEY
  if (!hwSigningFileData.every((f) => isPaymentKeyPath(classifyPath(f.path)))) {
    throw Error(Errors.InvalidPoolPayerSigningFileError)
  }
}

const validateMultisigWitnesses = (
  body: AnyTxBody,
  hwSigningFileData: HwSigningData[],
) => {
  const {
    paymentSigningFiles,
    stakeSigningFiles,
    dRepSigningFiles,
    committeeColdSigningFiles,
    committeeHotSigningFiles,
    poolColdSigningFiles,
    mintSigningFiles,
  } = filterSigningFiles(hwSigningFileData)

  if (paymentSigningFiles.length > 0) {
    throw Error(Errors.TooManyPaymentSigningFilesError)
  }
  if (stakeSigningFiles.length > 0) {
    throw Error(Errors.TooManyStakeSigningFilesError)
  }
  if (dRepSigningFiles.length > 0) {
    throw Error(Errors.TooManyDRepSigningFilesError)
  }
  if (committeeColdSigningFiles.length > 0) {
    throw Error(Errors.TooManyCommitteeColdSigningFilesError)
  }
  if (committeeHotSigningFiles.length > 0) {
    throw Error(Errors.TooManyCommitteeHotSigningFilesError)
  }
  if (poolColdSigningFiles.length > 0) {
    throw Error(Errors.TooManyPoolColdSigningFilesError)
  }
  if (!body.mint?.length && mintSigningFiles.length > 0) {
    throw Error(Errors.TooManyMintSigningFilesError)
  }
}

const validatePlutusWitnesses = (
  body: AnyTxBody,
  hwSigningFileData: HwSigningData[],
) => {
  const {poolColdSigningFiles} = filterSigningFiles(hwSigningFileData)

  if (poolColdSigningFiles.length > 0) {
    throw Error(Errors.TooManyPoolColdSigningFilesError)
  }
}

const validateNetworkId = (
  cliNetworkId: number,
  bodyNetworkId: Uint | undefined,
): void => {
  if (bodyNetworkId !== undefined && bodyNetworkId !== cliNetworkId) {
    throw Error(Errors.NetworkIdMismatchError)
  }
}

// The device gets only the credential of a reward account and adds the network id itself.
const validateRewardAccountNetworkIds = (
  cliNetworkId: number,
  body: AnyTxBody,
): void => {
  const items = [
    ...(body.withdrawals ?? []),
    ...(body.directDeposits ?? []),
    ...(body.accountBalanceIntervals ?? []),
    ...(body.startingAccountBalanceIntervals ?? []),
  ]
  if (
    items.some(
      ({rewardAccount}) =>
        getShelleyAddressNetworkId(rewardAccount) !== cliNetworkId,
    )
  ) {
    throw Error(Errors.RewardAccountNetworkIdMismatchError)
  }
}

// Unrestricted mode (Ledger app v8 + expert mode) intentionally relaxes the per-mode structural
// checks: the device shows every transaction element and trusts the expert user to review them.
// The only invariant the Ledger app keeps is that a pool registration certificate must not be
// present (those have their own dedicated signing modes), so that is all we enforce here.
const validateUnrestrictedWitnesses = (body: AnyTxBody): void => {
  const hasPoolRegistrationCert = body.certificates?.items.some(
    (cert) => cert.type === CertificateType.POOL_REGISTRATION,
  )
  if (hasPoolRegistrationCert) {
    throw Error(Errors.PoolRegistrationCertificateNotAllowedInUnrestrictedMode)
  }
}

const validateWitnessing = (
  params: TxSigningParameters | SubTxSigningParameters,
): void => {
  // verifies whether signing parameters correspond to each other
  const body: AnyTxBody = 'tx' in params ? params.tx.body : params.subTx.body
  const {hwSigningFileData} = params

  validateNetworkId(params.network.networkId, body.networkId)
  validateRewardAccountNetworkIds(params.network.networkId, body)
  // the device signs the nested bodies with the top-level network id
  if ('tx' in params) {
    params.tx.body.subTransactions?.items.forEach((subTx) => {
      validateNetworkId(params.network.networkId, subTx.body.networkId)
      validateRewardAccountNetworkIds(params.network.networkId, subTx.body)
    })
  }

  switch (params.signingMode) {
    case SigningMode.ORDINARY_TRANSACTION:
      validateOrdinaryWitnesses(body, hwSigningFileData)
      break

    case SigningMode.POOL_REGISTRATION_AS_OWNER:
      validatePoolOwnerWitnesses(body, hwSigningFileData)
      break

    case SigningMode.POOL_REGISTRATION_AS_OPERATOR:
      validatePoolOperatorWitnesses(body, hwSigningFileData)
      break

    case SigningMode.POOL_REGISTRATION_AS_PAYER:
    case SigningMode.POOL_RETIREMENT_AS_PAYER:
      validatePoolPayerWitnesses(body, hwSigningFileData)
      break

    case SigningMode.MULTISIG_TRANSACTION:
      validateMultisigWitnesses(body, hwSigningFileData)
      break

    case SigningMode.PLUTUS_TRANSACTION:
      validatePlutusWitnesses(body, hwSigningFileData)
      break

    case SigningMode.UNRESTRICTED:
      validateUnrestrictedWitnesses(body)
      break

    default:
      throw Error(Errors.Unreachable)
  }
}

export {validateWitnessing}
