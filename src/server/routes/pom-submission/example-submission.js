import { randomBytes, randomInt } from 'node:crypto'

// TEMPORARY. Delete this folder to remove the manual POM submission page.
// Single examples use one scheme id. The multiple member batch starts at that
// scheme and continues through the next ids, with several members on each
// scheme. Each example randomises the member id, name and tonnes where that
// still fits the selected case.
// The API stores batteryCategory as Portable. A request posts chemistry only.

const schemeOrgId = '674a1b2c3d4e5f6789012345'
const multipleMemberSchemeCount = 4
const membersPerScheme = 2

function incrementedSchemeOrgId(offset) {
  return (BigInt(`0x${schemeOrgId}`) + BigInt(offset))
    .toString(16)
    .padStart(schemeOrgId.length, '0')
}

const multipleMemberSchemeOrgIds = Array.from(
  { length: multipleMemberSchemeCount },
  (_, offset) => incrementedSchemeOrgId(offset)
)
const exampleSubmissionId = '674a1b2c3d4e5f6789012346'
const tonnesDecimalPlaces = 3
const memberOrgIdBytes = 12
const memberNameSuffixMin = 1000
const memberNameSuffixMax = 9999
const firstExampleYear = 2025
const secondExampleYear = 2026
const exampleYears = [firstExampleYear, secondExampleYear]
const exampleQuarters = ['Quarter 1', 'Quarter 2']
const memberFullSetStartYear = 2021

function yearsThrough(startYear, endYear) {
  const years = []

  for (let year = startYear; year <= endYear; year += 1) {
    years.push(year)
  }

  return years
}

const memberFullSetYears = yearsThrough(
  memberFullSetStartYear,
  secondExampleYear
)
const memberFullSetQuarters = [
  'Quarter 1',
  'Quarter 2',
  'Quarter 3',
  'Quarter 4'
]
const memberBprnReference = '000123'
const examplePageNumber = 1
const examplePageSize = 10
const dottedLine = '....................'

export const defaultExampleKind = 'full'

const separator = { separator: true, text: dottedLine }

export const exampleKinds = [
  { value: 'full', text: 'Full submission' },
  { value: 'minimum', text: 'Minimum submission' },
  { value: 'trim', text: 'Trim' },
  { value: 'invalid-missing', text: 'Invalid - missing req fields' },
  { value: 'invalid-null', text: 'Invalid - NULL req fields' },
  { value: 'invalid-blank', text: 'Invalid - blank req fields' },
  { value: 'invalid-format', text: 'Invalid - wrong field format' },
  { value: 'invalid-duplicate', text: 'Invalid - duplicate classification' },
  { value: 'invalid-bprn-year', text: 'Invalid - BPRN year mismatch' },
  { value: 'invalid-unknown', text: 'Invalid - unknown property' },
  separator,
  { value: 'batch-two', text: 'Batch - two submissions' },
  { value: 'batch-member', text: 'Batch - member full set' },
  { value: 'batch-members', text: 'Batch - multiple members full set' },
  { value: 'batch-empty', text: 'Batch - empty' },
  { value: 'batch-null', text: 'Batch - null item' },
  { value: 'batch-repeated', text: 'Batch - repeated key' },
  { value: 'batch-invalid', text: 'Batch - invalid item' },
  { value: 'batch-mixed', text: 'Batch - mixed errors' },
  separator,
  { value: 'get-by-id', text: 'Get by id' },
  separator,
  {
    value: 'get-by-scheme',
    text: 'Get by scheme id with years and quarters'
  },
  {
    value: 'get-by-member',
    text: 'Get by member id with years and paginated'
  }
]

const memberNames = [
  'Northwind Batteries Ltd',
  'Harbour Cells Ltd',
  'Greenfield Storage Ltd',
  'Pennine Power Ltd',
  'Severn Batteries Ltd'
]

const chemistries = ['Alkaline', 'Lead acid', 'Lithium']

function pretty(value) {
  return JSON.stringify(value, null, 2)
}

function padded(value) {
  return `  ${value}  `
}

function tonnes() {
  return `${randomInt(1, 100)}.${String(randomInt(0, 1000)).padStart(tonnesDecimalPlaces, '0')}`
}

function negativeTonnes() {
  return `-${tonnes()}`
}

function memberBprn(year) {
  return `BPRN-EA-${year}-${memberBprnReference}`
}

function member() {
  const memberName = `${memberNames[randomInt(memberNames.length)]} ${randomInt(memberNameSuffixMin, memberNameSuffixMax)}`

  return {
    schemeOrgId,
    memberOrgId: randomBytes(memberOrgIdBytes).toString('hex'),
    memberName,
    memberBprn: memberBprn(secondExampleYear),
    schemeMembershipRef: 'SCH-00417',
    compliancePeriodYear: secondExampleYear,
    compliancePeriodQuarter: 'Quarter 2',
    dataBasis: 'Actual'
  }
}

function classificationAt(index) {
  return {
    chemistry: chemistries[index % chemistries.length]
  }
}

function entry(index, tonnesValue = tonnes()) {
  return {
    classification: classificationAt(index),
    tonnes: tonnesValue
  }
}

function twoIndexes() {
  const first = randomInt(chemistries.length)
  return [first, (first + 1) % chemistries.length]
}

function fullSubmission() {
  const [first, second] = twoIndexes()

  return {
    ...member(),
    tonnageEntries: [entry(first), entry(second)]
  }
}

function minimumSubmission() {
  return {
    ...member(),
    tonnageEntries: [entry(randomInt(chemistries.length))]
  }
}

function trimmedSubmission() {
  const submission = fullSubmission()

  return {
    schemeOrgId: padded(submission.schemeOrgId),
    memberOrgId: padded(submission.memberOrgId),
    memberName: padded(submission.memberName),
    memberBprn: padded(submission.memberBprn),
    schemeMembershipRef: padded(submission.schemeMembershipRef),
    compliancePeriodYear: submission.compliancePeriodYear,
    compliancePeriodQuarter: padded(submission.compliancePeriodQuarter),
    dataBasis: padded(submission.dataBasis),
    tonnageEntries: submission.tonnageEntries.map((item) => ({
      classification: {
        chemistry: padded(item.classification.chemistry)
      },
      tonnes: padded(item.tonnes)
    }))
  }
}

function missingRequired() {
  return {}
}

function nullRequired() {
  return {
    schemeOrgId: null,
    memberOrgId: null,
    memberName: null,
    memberBprn: null,
    schemeMembershipRef: null,
    compliancePeriodYear: null,
    compliancePeriodQuarter: null,
    dataBasis: null,
    tonnageEntries: [{ classification: null, tonnes: null }]
  }
}

function blankRequired() {
  return {
    schemeOrgId: '',
    memberOrgId: '',
    memberName: '',
    memberBprn: '',
    schemeMembershipRef: '',
    compliancePeriodYear: '',
    compliancePeriodQuarter: '',
    dataBasis: '',
    tonnageEntries: [
      {
        classification: { chemistry: '' },
        tonnes: ''
      }
    ]
  }
}

function wrongFormat() {
  return {
    ...member(),
    schemeOrgId: 'not-an-object-id',
    memberOrgId: 'not-an-object-id',
    memberBprn: 'not-a-bprn',
    compliancePeriodYear: 999,
    tonnageEntries: [entry(0, negativeTonnes())]
  }
}

function duplicateClassification() {
  const classification = classificationAt(randomInt(chemistries.length))

  return {
    ...member(),
    tonnageEntries: [
      { classification, tonnes: tonnes() },
      { classification: { ...classification }, tonnes: tonnes() }
    ]
  }
}

function bprnYearMismatch() {
  return {
    ...minimumSubmission(),
    memberBprn: memberBprn(firstExampleYear)
  }
}

function unknownProperty() {
  return {
    ...minimumSubmission(),
    regulatorNote: 'ignore me'
  }
}

function batchTwo() {
  return [fullSubmission(), fullSubmission()]
}

function batchMemberFullSet() {
  const identity = member()

  return memberFullSetYears.flatMap((year) =>
    memberFullSetQuarters.map((quarter) => {
      const [first, second] = twoIndexes()

      return {
        schemeOrgId: identity.schemeOrgId,
        memberOrgId: identity.memberOrgId,
        memberName: identity.memberName,
        memberBprn: memberBprn(year),
        schemeMembershipRef: identity.schemeMembershipRef,
        compliancePeriodYear: year,
        compliancePeriodQuarter: quarter,
        dataBasis: identity.dataBasis,
        tonnageEntries: [entry(first), entry(second)]
      }
    })
  )
}

// 2026 stops at Quarter 3. The single-member full set still includes Quarter 4.
// Schemes start at the main test id and increment by one. Each scheme has
// several members, so a year of calculations can be read for one scheme or
// for every scheme.
function batchMultipleMembersFullSet() {
  const submissions = []

  for (const memberSchemeOrgId of multipleMemberSchemeOrgIds) {
    for (
      let memberIndex = 0;
      memberIndex < membersPerScheme;
      memberIndex += 1
    ) {
      submissions.push(
        ...batchMemberFullSet()
          .filter(
            (submission) =>
              submission.compliancePeriodYear !== secondExampleYear ||
              submission.compliancePeriodQuarter !== 'Quarter 4'
          )
          .map((submission) => ({
            ...submission,
            schemeOrgId: memberSchemeOrgId
          }))
      )
    }
  }

  return submissions
}

function batchEmpty() {
  return []
}

function batchNullItem() {
  return [minimumSubmission(), null]
}

function batchRepeated() {
  const first = minimumSubmission()

  return [
    first,
    {
      ...first,
      tonnageEntries: [entry(randomInt(chemistries.length))]
    }
  ]
}

function batchInvalidItem() {
  return [minimumSubmission(), { ...minimumSubmission(), memberName: '' }]
}

function batchMixedErrors() {
  const duplicated = minimumSubmission()

  return [
    minimumSubmission(),
    minimumSubmission(),
    duplicated,
    {
      ...duplicated,
      tonnageEntries: [entry(randomInt(chemistries.length))]
    },
    null,
    { ...minimumSubmission(), memberName: '' },
    {
      ...minimumSubmission(),
      tonnageEntries: [entry(0, '12.5')]
    },
    duplicateClassification(),
    bprnYearMismatch()
  ]
}

function getById() {
  return {
    id: exampleSubmissionId
  }
}

function getByScheme() {
  return {
    schemeOrgId,
    compliancePeriodYears: exampleYears,
    compliancePeriodQuarters: exampleQuarters
  }
}

function getByMember() {
  return {
    memberOrgId: randomBytes(memberOrgIdBytes).toString('hex'),
    compliancePeriodYears: exampleYears,
    pageNumber: examplePageNumber,
    pageSize: examplePageSize,
    returnCurrentOnly: false
  }
}

const builders = {
  full: fullSubmission,
  minimum: minimumSubmission,
  trim: trimmedSubmission,
  'invalid-missing': missingRequired,
  'invalid-null': nullRequired,
  'invalid-blank': blankRequired,
  'invalid-format': wrongFormat,
  'invalid-duplicate': duplicateClassification,
  'invalid-bprn-year': bprnYearMismatch,
  'invalid-unknown': unknownProperty,
  'batch-two': batchTwo,
  'batch-member': batchMemberFullSet,
  'batch-members': batchMultipleMembersFullSet,
  'batch-empty': batchEmpty,
  'batch-null': batchNullItem,
  'batch-repeated': batchRepeated,
  'batch-invalid': batchInvalidItem,
  'batch-mixed': batchMixedErrors,
  'get-by-id': getById,
  'get-by-scheme': getByScheme,
  'get-by-member': getByMember
}

export function buildExampleSubmission(kind = defaultExampleKind) {
  const build = builders[kind] ?? builders[defaultExampleKind]
  return pretty(build())
}
