import { gzipSync } from 'node:zlib'

import { vi } from 'vitest'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { pomSubmissionPage } from './controller.js'

import {
  buildExampleSubmission,
  defaultExampleKind,
  exampleKinds
} from './example-submission.js'

function extractCrumb(html) {
  return html.match(/name="crumb" value="([^"]+)"/)?.[1]
}

function cookieHeader(setCookie) {
  return setCookie.map((cookie) => cookie.split(';')[0]).join('; ')
}

function memberOrgId(html) {
  return html.match(/memberOrgId(?:&quot;|"): (?:&quot;|")([0-9a-f]{24})/)?.[1]
}

const signedIn = {
  strategy: 'session',
  credentials: {
    id: 'user-123',
    sessionId: 'sid',
    scope: ['user'],
    accessToken: 'access-token'
  }
}

describe('#pomSubmissionController', () => {
  const originalFetch = globalThis.fetch
  let server

  async function signedInPost(payload) {
    const getResponse = await server.inject({
      method: 'GET',
      url: '/pom-submission',
      auth: signedIn
    })

    return server.inject({
      method: 'POST',
      url: '/pom-submission',
      headers: {
        cookie: cookieHeader(getResponse.headers['set-cookie'])
      },
      payload: {
        ...payload,
        crumb: extractCrumb(getResponse.result)
      },
      auth: signedIn
    })
  }

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    globalThis.fetch = originalFetch
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    globalThis.fetch = originalFetch
  })

  test('Should redirect signed-out users to sign in', async () => {
    const { headers, statusCode } = await server.inject({
      method: 'GET',
      url: '/pom-submission'
    })

    expect(statusCode).toBe(302)
    expect(headers.location).toBe('/auth/sign-in?redirect=%2Fpom-submission')
  })

  test('Should render an example request for signed-in users', async () => {
    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: '/pom-submission',
      auth: signedIn
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('POM submission test page')
    expect(result).toContain('pom-submission-temporary-banner')
    expect(result).toContain('>POM submission saving</h1>')
    expect(result).toContain(
      'This screen is only for trying the submissions API. It is not part of the live service and will be removed prior to go live.'
    )
    expect(result).not.toContain('Example JSON')
    expect(result).toContain('Request JSON')
    expect(result).toContain('rows="33"')
    expect(result).not.toContain('data-scroll-to')
    expect(result).toContain('formaction="/pom-submission#request-json"')
    expect(result).toContain('formaction="/pom-submission#create-single"')
    expect(result).toContain('formaction="/pom-submission#amend-single"')
    expect(result).toContain('formaction="/pom-submission#batch-upsert"')
    expect(result).toContain('formaction="/pom-submission#get-by-id"')
    expect(result).toContain('formaction="/pom-submission#get-multiples"')
    expect(result.indexOf('id="amend-single"')).toBeLessThan(
      result.indexOf('id="batch-upsert"')
    )
    expect(result.indexOf('id="batch-upsert"')).toBeLessThan(
      result.indexOf('id="get-by-id"')
    )
    expect(result).toContain('Create single')
    expect(result).toContain('Amend single')
    expect(result).toContain('Batch upsert')
    expect(result).toContain('Get by id')
    expect(result).toContain('Get multiples')
    expect(
      result.match(/<option disabled>....................<\/option>/g)
    ).toHaveLength(3)
    expect(result).toContain('Batch - two submissions')
    expect(result).toContain('Batch - member full set')
    expect(result).toContain('Batch - multiple members full set')
    expect(result).toContain('Batch - empty')
    expect(result.indexOf('Batch - two submissions')).toBeLessThan(
      result.indexOf('Batch - member full set')
    )
    expect(result.indexOf('Batch - member full set')).toBeLessThan(
      result.indexOf('Batch - multiple members full set')
    )
    expect(result.indexOf('Batch - multiple members full set')).toBeLessThan(
      result.indexOf('Batch - empty')
    )
    expect(result).toContain('Batch - null item')
    expect(result).toContain('Batch - repeated key')
    expect(result).toContain('Batch - invalid item')
    expect(result).toContain('Batch - mixed errors')
    expect(result).toContain('Get by scheme id with years and quarters')
    expect(result).toContain('Get by member id with years and paginated')
    expect(result).not.toContain('Send request')
    expect(result).toContain('Update json')
    expect(result).not.toContain('New example')
    expect(result).toContain('value="full" selected')
    expect(result).not.toContain('batteryCategory')
    expect(result).not.toContain('subCategory')
    expect(result).not.toContain('cellType')
    expect(result).not.toContain('equipmentState')
    expect(result.match(/chemistry/g)).toHaveLength(2)
    expect(result).toContain('BPRN-EA-2026-000123')
    expect(memberOrgId(result)).toMatch(/^[0-9a-f]{24}$/)
    expect(result).toContain('name="crumb"')
  })

  test('Should replace the example with a new member', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const getResponse = await server.inject({
      method: 'GET',
      url: '/pom-submission',
      auth: signedIn
    })
    const firstMemberOrgId = memberOrgId(getResponse.result)

    const { result, statusCode } = await server.inject({
      method: 'POST',
      url: '/pom-submission',
      headers: {
        cookie: cookieHeader(getResponse.headers['set-cookie'])
      },
      payload: {
        crumb: extractCrumb(getResponse.result),
        intent: 'update-json',
        exampleKind: 'minimum',
        submissionJson: '{not json',
        responseStatusCode: '201',
        responseStatusText: 'Created',
        responseBody: '{"id":"kept-response"}'
      },
      auth: signedIn
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(memberOrgId(result)).toMatch(/^[0-9a-f]{24}$/)
    expect(memberOrgId(result)).not.toBe(firstMemberOrgId)
    expect(result).not.toContain(firstMemberOrgId)
    expect(result).toContain('value="minimum" selected')
    expect(result).toContain('data-scroll-to="request-json"')
    expect(result).not.toContain('batteryCategory')
    expect(result).not.toContain('subCategory')
    expect(result.match(/chemistry/g)).toHaveLength(1)
    expect(result).toContain('201 Created')
    expect(result).toContain('kept-response')
    expect(result).toContain('name="responseStatusCode" value="201"')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should show the API status and body after posting', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { id: '674a1b2c3d4e5f6789012347', status: 'Submitted' },
          { status: 201, statusText: 'Created' }
        )
      )
    globalThis.fetch = fetchMock

    const getResponse = await server.inject({
      method: 'GET',
      url: '/pom-submission',
      auth: signedIn
    })
    const submissionJson = JSON.stringify({
      schemeOrgId: '674a1b2c3d4e5f6789012345',
      memberName: 'Northwind Batteries Ltd'
    })

    const { result, statusCode } = await server.inject({
      method: 'POST',
      url: '/pom-submission',
      headers: {
        cookie: cookieHeader(getResponse.headers['set-cookie'])
      },
      payload: {
        crumb: extractCrumb(getResponse.result),
        intent: 'post',
        submissionJson
      },
      auth: signedIn
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('201 Created')
    expect(result).toContain('data-scroll-to="create-single"')
    expect(result).toContain('674a1b2c3d4e5f6789012347')
    expect(result).toContain('Submitted')
    expect(fetchMock).toHaveBeenCalledWith(
      new URL('/pom-submissions', 'http://localhost:8086'),
      {
        method: 'POST',
        headers: {
          accept: 'application/json',
          authorization: 'Bearer access-token',
          'content-type': 'application/json'
        },
        body: submissionJson
      }
    )
  })

  test('Should show an API error body without hiding the status code', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json(
        {
          title: 'Bad Request',
          errors: {
            Submission: [
              'A current submission already exists for this scheme, member, year and quarter.'
            ]
          }
        },
        { status: 400, statusText: 'Bad Request' }
      )
    )
    globalThis.fetch = fetchMock

    const getResponse = await server.inject({
      method: 'GET',
      url: '/pom-submission',
      auth: signedIn
    })

    const { result, statusCode } = await server.inject({
      method: 'POST',
      url: '/pom-submission',
      headers: {
        cookie: cookieHeader(getResponse.headers['set-cookie'])
      },
      payload: {
        crumb: extractCrumb(getResponse.result),
        intent: 'post',
        submissionJson: '{"schemeOrgId":"674a1b2c3d4e5f6789012345"}'
      },
      auth: signedIn
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('400 Bad Request')
    expect(result).toContain('A current submission already exists')
  })

  test('Should reject JSON that is not an object before calling the API', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const getResponse = await server.inject({
      method: 'GET',
      url: '/pom-submission',
      auth: signedIn
    })

    const { result, statusCode } = await server.inject({
      method: 'POST',
      url: '/pom-submission',
      headers: {
        cookie: cookieHeader(getResponse.headers['set-cookie'])
      },
      payload: {
        crumb: extractCrumb(getResponse.result),
        intent: 'post',
        submissionJson: '[1, 2]'
      },
      auth: signedIn
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(result).toContain('Enter valid JSON')
    expect(result).toContain('[1, 2]')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should reject JSON that cannot be parsed before calling the API', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'post',
      submissionJson: '{not json'
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(result).toContain('Enter valid JSON')
    expect(result).toContain('{not json')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should say the request could not be read when the payload is invalid', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const withJson = await signedInPost({
      exampleKind: 'full',
      submissionJson: '{"kept":true}'
    })

    expect(withJson.statusCode).toBe(statusCodes.badRequest)
    expect(withJson.result).toContain('The request could not be read')
    expect(withJson.result).toMatch(/\{(?:&quot;|")kept(?:&quot;|"):true\}/)

    const withoutJson = await signedInPost({
      intent: 'nope'
    })

    expect(withoutJson.statusCode).toBe(statusCodes.badRequest)
    expect(withoutJson.result).toContain('The request could not be read')
    expect(withoutJson.result).toContain('name="submissionJson"')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should patch one submission', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { id: '674a1b2c3d4e5f6789012348', status: 'Submitted' },
          { status: 200, statusText: 'OK' }
        )
      )
    globalThis.fetch = fetchMock

    const submissionJson = JSON.stringify({
      schemeOrgId: '674a1b2c3d4e5f6789012345',
      memberOrgId: '674a1b2c3d4e5f6789012711',
      memberName: 'Northwind Batteries Ltd'
    })

    const { result, statusCode } = await signedInPost({
      intent: 'patch',
      submissionJson
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('200 OK')
    expect(result).toContain('data-scroll-to="amend-single"')
    expect(result).toContain('674a1b2c3d4e5f6789012348')
    expect(fetchMock).toHaveBeenCalledWith(
      new URL('/pom-submissions', 'http://localhost:8086'),
      {
        method: 'PATCH',
        headers: {
          accept: 'application/json',
          authorization: 'Bearer access-token',
          'content-type': 'application/json'
        },
        body: submissionJson
      }
    )
  })

  test('Should post a batch of submissions', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json(
          ['674a1b2c3d4e5f6789012348', '674a1b2c3d4e5f6789012349'],
          { status: 200, statusText: 'OK' }
        )
      )
    globalThis.fetch = fetchMock

    const submissionJson = JSON.stringify([
      { schemeOrgId: '674a1b2c3d4e5f6789012345' },
      { schemeOrgId: '674a1b2c3d4e5f6789012345' }
    ])

    const { result, statusCode } = await signedInPost({
      intent: 'upsert-batch',
      submissionJson
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('200 OK')
    expect(result).toContain('data-scroll-to="batch-upsert"')
    expect(result).toContain('674a1b2c3d4e5f6789012348')
    expect(fetchMock).toHaveBeenCalledWith(
      new URL('/pom-submissions/upsert-batch', 'http://localhost:8086'),
      {
        method: 'POST',
        headers: {
          accept: 'application/json',
          authorization: 'Bearer access-token',
          'content-type': 'application/json'
        },
        body: submissionJson
      }
    )
  })

  test('Should ask for a JSON array before upserting a batch', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'upsert-batch',
      submissionJson: '{"schemeOrgId":"674a1b2c3d4e5f6789012345"}'
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(result).toContain('Enter a JSON array')
    expect(result).toContain('data-scroll-to="batch-upsert"')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should reject a batch that is not JSON before calling the API', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'upsert-batch',
      submissionJson: '{not json'
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(result).toContain('Enter valid JSON')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should ask for JSON before upserting a batch', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'upsert-batch'
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(result).toContain('Enter the JSON to upsert')
    expect(result).toContain('data-scroll-to="batch-upsert"')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should ask for JSON before amending a submission', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'patch'
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(result).toContain('Enter the JSON to amend')
    expect(result).toContain('data-scroll-to="amend-single"')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should ask for JSON when the submission is empty', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'post'
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(result).toContain('Enter the JSON to post')
    expect(result).toContain('data-scroll-to="create-single"')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should drop a stored response when the status code is blank', async () => {
    const { result, statusCode } = await signedInPost({
      intent: 'update-json',
      exampleKind: 'full',
      responseStatusCode: '',
      responseStatusText: 'Created',
      responseBody: 'should-not-keep'
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).not.toContain('should-not-keep')
    expect(result).not.toContain('name="responseStatusCode"')
    expect(result).toContain('data-scroll-to="request-json"')
  })

  test('Should keep a response when the status text and body are missing', async () => {
    const { result, statusCode } = await signedInPost({
      intent: 'update-json',
      exampleKind: 'full',
      responseStatusCode: '201'
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('201')
    expect(result).toContain('name="responseStatusText" value=""')
    expect(result).toContain('name="responseBody" value=""')
  })

  test('Should show an empty API body', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(null, { status: 204, statusText: 'No Content' })
      )

    const { result, statusCode } = await signedInPost({
      intent: 'post',
      submissionJson: '{"schemeOrgId":"674a1b2c3d4e5f6789012345"}'
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('204 No Content')
    expect(result).toContain('(empty body)')
  })

  test('Should show a non-JSON API body unchanged', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('plain text', {
        status: 200,
        statusText: 'OK'
      })
    )

    const { result, statusCode } = await signedInPost({
      intent: 'post',
      submissionJson: '{"schemeOrgId":"674a1b2c3d4e5f6789012345"}'
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('200 OK')
    expect(result).toContain('plain text')
  })

  test('Should read one submission by id', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { id: '674a1b2c3d4e5f6789012346', status: 'Submitted' },
          { status: 200, statusText: 'OK' }
        )
      )
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'get-by-id',
      submissionJson: JSON.stringify({
        id: '  674a1b2c3d4e5f6789012346  '
      })
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('200 OK')
    expect(result).toContain('data-scroll-to="get-by-id"')
    expect(result).toContain('Submitted')
    expect(fetchMock).toHaveBeenCalledWith(
      new URL(
        '/pom-submissions/674a1b2c3d4e5f6789012346',
        'http://localhost:8086'
      ),
      {
        method: 'GET',
        headers: {
          accept: 'application/json',
          authorization: 'Bearer access-token'
        }
      }
    )
  })

  test('Should inflate a gzip response when reading one submission', async () => {
    const body = JSON.stringify({
      id: '674a1b2c3d4e5f6789012346',
      status: 'Submitted'
    })
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(gzipSync(body), {
        status: 200,
        statusText: 'OK',
        headers: { 'content-encoding': 'gzip' }
      })
    )
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'get-by-id',
      submissionJson: JSON.stringify({
        id: '674a1b2c3d4e5f6789012346'
      })
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Submitted')
    expect(result).not.toContain('content-encoding')
  })

  test('Should read JSON when fetch has already inflated the gzip body', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: '674a1b2c3d4e5f6789012346',
          status: 'Submitted'
        }),
        {
          status: 200,
          statusText: 'OK',
          headers: { 'content-encoding': 'gzip' }
        }
      )
    )

    const { result, statusCode } = await signedInPost({
      intent: 'get-by-id',
      submissionJson: JSON.stringify({
        id: '674a1b2c3d4e5f6789012346'
      })
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Submitted')
  })

  test('Should ask for an id before reading one submission', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'get-by-id',
      submissionJson: '{"schemeOrgId":"674a1b2c3d4e5f6789012345"}'
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(result).toContain('Enter a JSON object with an id')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should ask for JSON before reading submissions', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const { result, statusCode } = await signedInPost({
      intent: 'get-multiples'
    })

    expect(statusCode).toBe(statusCodes.badRequest)
    expect(result).toContain('Enter the JSON to send')
    expect(result).toContain('data-scroll-to="get-multiples"')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should read submissions for a scheme, years and quarters', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { items: [], pageNumber: 1, pageSize: 0, totalCount: 0 },
          { status: 200, statusText: 'OK' }
        )
      )
    globalThis.fetch = fetchMock

    const submissionJson = JSON.stringify({
      schemeOrgId: '674a1b2c3d4e5f6789012345',
      compliancePeriodYears: [2025, 2026],
      compliancePeriodQuarters: ['Quarter 1', 'Quarter 2'],
      tonnageEntries: [{ tonnes: '1.000' }]
    })

    const { result, statusCode } = await signedInPost({
      intent: 'get-multiples',
      submissionJson
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('200 OK')
    expect(result).toContain('data-scroll-to="get-multiples"')

    const [url, options] = fetchMock.mock.calls[0]
    expect(url.pathname).toBe('/pom-submissions')
    expect(url.searchParams.get('schemeOrgId')).toBe('674a1b2c3d4e5f6789012345')
    expect(url.searchParams.getAll('compliancePeriodYears')).toEqual([
      '2025',
      '2026'
    ])
    expect(url.searchParams.getAll('compliancePeriodQuarters')).toEqual([
      'Quarter 1',
      'Quarter 2'
    ])
    expect(url.searchParams.has('tonnageEntries')).toBe(false)
    expect(options).toEqual({
      method: 'GET',
      headers: {
        accept: 'application/json',
        'accept-encoding': 'gzip',
        authorization: 'Bearer access-token'
      }
    })
  })

  test('Should read a page of submissions for a member and years', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ items: [] }, { status: 200, statusText: 'OK' })
      )
    globalThis.fetch = fetchMock

    const { statusCode } = await signedInPost({
      intent: 'get-multiples',
      submissionJson: JSON.stringify({
        memberOrgId: '674a1b2c3d4e5f6789012711',
        compliancePeriodYears: [2026],
        pageNumber: 2,
        pageSize: 10,
        returnCurrentOnly: false
      })
    })

    expect(statusCode).toBe(statusCodes.ok)

    const [url] = fetchMock.mock.calls[0]
    expect(url.searchParams.get('memberOrgId')).toBe('674a1b2c3d4e5f6789012711')
    expect(url.searchParams.getAll('compliancePeriodYears')).toEqual(['2026'])
    expect(url.searchParams.get('pageNumber')).toBe('2')
    expect(url.searchParams.get('pageSize')).toBe('10')
    expect(url.searchParams.get('returnCurrentOnly')).toBe('false')
  })

  test('Should show a problem when the API call fails', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('network down'))

    const { result, statusCode } = await signedInPost({
      intent: 'post',
      submissionJson: '{"schemeOrgId":"674a1b2c3d4e5f6789012345"}'
    })

    expect(statusCode).toBe(statusCodes.internalServerError)
    expect(result).toContain('There was a problem calling the API')
    expect(result).toContain('Error: POM submission test page')
  })

  test('Should fall back when the example kind or JSON is missing', () => {
    const page = pomSubmissionPage(
      { plugins: { crumb: 'crumb-token' } },
      { exampleKind: 'not-a-kind' }
    )

    expect(page.exampleKind).toBe(defaultExampleKind)
    expect(page.submissionJson).toBe('')
    expect(page.crumb).toBe('crumb-token')
    expect(page.pageTitle).toBe('POM submission test page')
    expect(page.heading).toBe('POM submission saving')
    expect(page.temporaryLabel).toBe('Temporary test page')
    expect(page.breadcrumbs[1].text).toBe('POM submission test page')
  })
})

function parsedExample(kind) {
  return JSON.parse(buildExampleSubmission(kind))
}

describe('#buildExampleSubmission', () => {
  test('Should fall back to the full example for an unknown kind', () => {
    const body = parsedExample('not-a-kind')

    expect(body.tonnageEntries).toHaveLength(2)
    expect(body.compliancePeriodYear).toBe(2026)
  })

  test('Should default to a full submission with two tonnage entries', () => {
    const body = parsedExample()

    expect(defaultExampleKind).toBe('full')
    expect(body.tonnageEntries).toHaveLength(2)
    expect(body.tonnageEntries[0].classification).toEqual({
      chemistry: expect.any(String)
    })
    expect(body.tonnageEntries[0].classification).not.toEqual(
      body.tonnageEntries[1].classification
    )
  })

  test('Should build a minimum submission with chemistry only', () => {
    const body = parsedExample('minimum')
    const classification = body.tonnageEntries[0].classification

    expect(body.tonnageEntries).toHaveLength(1)
    expect(classification).toEqual({
      chemistry: expect.any(String)
    })
  })

  test('Should pad every string when the example is trim', () => {
    const body = parsedExample('trim')

    expect(body.tonnageEntries).toHaveLength(2)
    expect(body.schemeOrgId).toMatch(/^ {2}\S.*\S {2}$/)
    expect(body.compliancePeriodYear).toBe(2026)
    expect(body.tonnageEntries[0].tonnes).toMatch(/^ {2}\d+\.\d{3} {2}$/)
    expect(body.tonnageEntries[0].classification).toEqual({
      chemistry: expect.stringMatching(/^ {2}\S.*\S {2}$/)
    })
  })

  test('Should build each invalid example', () => {
    expect(parsedExample('invalid-missing')).toEqual({})

    const nulled = parsedExample('invalid-null')
    expect(nulled.schemeOrgId).toBeNull()
    expect(nulled.compliancePeriodYear).toBeNull()
    expect(nulled.tonnageEntries[0].classification).toBeNull()
    expect(nulled.tonnageEntries[0].tonnes).toBeNull()

    const blank = parsedExample('invalid-blank')
    expect(blank.memberName).toBe('')
    expect(blank.compliancePeriodYear).toBe('')
    expect(blank.tonnageEntries[0].classification.chemistry).toBe('')
    expect(blank.tonnageEntries[0].tonnes).toBe('')

    const format = parsedExample('invalid-format')
    expect(format.schemeOrgId).toBe('not-an-object-id')
    expect(format.memberOrgId).toBe('not-an-object-id')
    expect(format.memberBprn).toBe('not-a-bprn')
    expect(format.compliancePeriodYear).toBe(999)
    expect(format.tonnageEntries[0].tonnes.startsWith('-')).toBe(true)

    const duplicate = parsedExample('invalid-duplicate')
    expect(duplicate.tonnageEntries[0].classification).toEqual(
      duplicate.tonnageEntries[1].classification
    )

    const mismatch = parsedExample('invalid-bprn-year')
    expect(mismatch.memberBprn).toBe('BPRN-EA-2025-000123')
    expect(mismatch.compliancePeriodYear).toBe(2026)

    const unknown = parsedExample('invalid-unknown')
    expect(unknown.regulatorNote).toBe('ignore me')
    expect(unknown.tonnageEntries).toHaveLength(1)
  })

  test('Should list the examples in dropdown order', () => {
    expect(exampleKinds.map((kind) => kind.text)).toEqual([
      'Full submission',
      'Minimum submission',
      'Trim',
      'Invalid - missing req fields',
      'Invalid - NULL req fields',
      'Invalid - blank req fields',
      'Invalid - wrong field format',
      'Invalid - duplicate classification',
      'Invalid - BPRN year mismatch',
      'Invalid - unknown property',
      '....................',
      'Batch - two submissions',
      'Batch - member full set',
      'Batch - multiple members full set',
      'Batch - empty',
      'Batch - null item',
      'Batch - repeated key',
      'Batch - invalid item',
      'Batch - mixed errors',
      '....................',
      'Get by id',
      '....................',
      'Get by scheme id with years and quarters',
      'Get by member id with years and paginated'
    ])
  })

  test('Should build batch upsert requests', () => {
    const two = parsedExample('batch-two')

    expect(two).toHaveLength(2)
    expect(two[0].schemeOrgId).toBe('674a1b2c3d4e5f6789012345')
    expect(two[1].schemeOrgId).toBe(two[0].schemeOrgId)
    expect(two[0].memberOrgId).not.toBe(two[1].memberOrgId)
    expect(two[0].tonnageEntries).toHaveLength(2)
    expect(two[1].tonnageEntries).toHaveLength(2)

    const memberSet = parsedExample('batch-member')
    const memberYears = [2021, 2022, 2023, 2024, 2025, 2026]
    const memberQuarters = ['Quarter 1', 'Quarter 2', 'Quarter 3', 'Quarter 4']
    const periods = memberSet.map(
      (item) => `${item.compliancePeriodYear} ${item.compliancePeriodQuarter}`
    )

    expect(memberSet).toHaveLength(24)
    expect(
      memberSet.every((item) => item.schemeOrgId === '674a1b2c3d4e5f6789012345')
    ).toBe(true)
    expect(new Set(memberSet.map((item) => item.memberOrgId)).size).toBe(1)
    expect(memberSet[0].memberOrgId).toMatch(/^[0-9a-f]{24}$/)
    expect(new Set(memberSet.map((item) => item.memberName)).size).toBe(1)
    expect(periods).toEqual(
      memberYears.flatMap((year) =>
        memberQuarters.map((quarter) => `${year} ${quarter}`)
      )
    )
    expect(
      memberSet.every(
        (item) =>
          item.memberBprn === `BPRN-EA-${item.compliancePeriodYear}-000123`
      )
    ).toBe(true)
    expect(memberSet.every((item) => item.tonnageEntries.length === 2)).toBe(
      true
    )

    const updatedMemberSet = parsedExample('batch-member')
    expect(updatedMemberSet[0].memberOrgId).not.toBe(memberSet[0].memberOrgId)
    expect(new Set(updatedMemberSet.map((item) => item.memberOrgId)).size).toBe(
      1
    )

    const membersSet = parsedExample('batch-members')
    const memberIds = [...new Set(membersSet.map((item) => item.memberOrgId))]
    const multipleMemberSchemeOrgIds = [
      '674a1b2c3d4e5f6789012345',
      '674a1b2c3d4e5f6789012346',
      '674a1b2c3d4e5f6789012347',
      '674a1b2c3d4e5f6789012348'
    ]
    const membersPerScheme = 2
    const submissionsPerMember = 23

    expect(membersSet).toHaveLength(
      multipleMemberSchemeOrgIds.length *
        membersPerScheme *
        submissionsPerMember
    )
    expect(
      membersSet.some(
        (item) =>
          item.compliancePeriodYear === 2026 &&
          item.compliancePeriodQuarter === 'Quarter 4'
      )
    ).toBe(false)
    expect(JSON.stringify(membersSet, null, 2).length).toBeLessThan(150_000)
    expect([...new Set(membersSet.map((item) => item.schemeOrgId))]).toEqual(
      multipleMemberSchemeOrgIds
    )
    expect(memberIds).toHaveLength(
      multipleMemberSchemeOrgIds.length * membersPerScheme
    )
    expect(memberIds.every((id) => /^[0-9a-f]{24}$/.test(id))).toBe(true)

    for (const [
      schemeIndex,
      schemeOrgId
    ] of multipleMemberSchemeOrgIds.entries()) {
      const schemeMemberIds = memberIds.slice(
        schemeIndex * membersPerScheme,
        (schemeIndex + 1) * membersPerScheme
      )

      expect(schemeMemberIds).toHaveLength(membersPerScheme)

      for (const memberOrgId of schemeMemberIds) {
        const submissions = membersSet.filter(
          (item) => item.memberOrgId === memberOrgId
        )
        const memberPeriods = submissions.map(
          (item) =>
            `${item.compliancePeriodYear} ${item.compliancePeriodQuarter}`
        )

        expect(new Set(submissions.map((item) => item.memberName)).size).toBe(1)
        expect(
          submissions.every((item) => item.schemeOrgId === schemeOrgId)
        ).toBe(true)
        expect(memberPeriods).toEqual(
          memberYears.flatMap((year) =>
            (year === 2026
              ? memberQuarters.filter((quarter) => quarter !== 'Quarter 4')
              : memberQuarters
            ).map((quarter) => `${year} ${quarter}`)
          )
        )
        expect(
          submissions.every(
            (item) =>
              item.memberBprn ===
                `BPRN-EA-${item.compliancePeriodYear}-000123` &&
              item.tonnageEntries.length === 2
          )
        ).toBe(true)
      }
    }

    const updatedMembersSet = parsedExample('batch-members')
    const updatedMemberIds = [
      ...new Set(updatedMembersSet.map((item) => item.memberOrgId))
    ]
    expect(updatedMemberIds).toHaveLength(
      multipleMemberSchemeOrgIds.length * membersPerScheme
    )
    expect(updatedMemberIds.some((id) => memberIds.includes(id))).toBe(false)
    expect([
      ...new Set(updatedMembersSet.map((item) => item.schemeOrgId))
    ]).toEqual(multipleMemberSchemeOrgIds)

    expect(parsedExample('batch-empty')).toEqual([])

    const nulled = parsedExample('batch-null')
    expect(nulled).toHaveLength(2)
    expect(nulled[0].memberOrgId).toMatch(/^[0-9a-f]{24}$/)
    expect(nulled[1]).toBeNull()

    const repeated = parsedExample('batch-repeated')
    expect(repeated[0].memberOrgId).toBe(repeated[1].memberOrgId)
    expect(repeated[0].compliancePeriodYear).toBe(
      repeated[1].compliancePeriodYear
    )
    expect(repeated[0].compliancePeriodQuarter).toBe(
      repeated[1].compliancePeriodQuarter
    )
    expect(repeated[0].tonnageEntries).not.toBe(repeated[1].tonnageEntries)

    const invalid = parsedExample('batch-invalid')
    expect(invalid[0].memberName).not.toBe('')
    expect(invalid[1].memberName).toBe('')
    expect(invalid[0].memberOrgId).not.toBe(invalid[1].memberOrgId)
  })

  test('Should build a batch that returns every error together', () => {
    const batch = parsedExample('batch-mixed')
    const valid = batch.slice(0, 3)
    const memberOrgIds = batch
      .filter((item) => item !== null)
      .map((item) => item.memberOrgId)

    expect(batch).toHaveLength(9)
    expect(valid.every((item) => item.memberName !== '')).toBe(true)
    expect(new Set(valid.map((item) => item.memberOrgId)).size).toBe(3)
    expect(batch[3].memberOrgId).toBe(batch[2].memberOrgId)
    expect(batch[3].schemeOrgId).toBe(batch[2].schemeOrgId)
    expect(batch[3].compliancePeriodYear).toBe(batch[2].compliancePeriodYear)
    expect(batch[3].compliancePeriodQuarter).toBe(
      batch[2].compliancePeriodQuarter
    )
    expect(batch[3].memberName).toBe(batch[2].memberName)
    expect(batch[4]).toBeNull()
    expect(batch[5].memberName).toBe('')
    expect(batch[6].tonnageEntries[0].tonnes).toBe('12.5')
    expect(batch[7].tonnageEntries[0].classification).toEqual(
      batch[7].tonnageEntries[1].classification
    )
    expect(batch[8].memberBprn).toBe('BPRN-EA-2025-000123')
    expect(batch[8].compliancePeriodYear).toBe(2026)
    expect(new Set(memberOrgIds).size).toBe(memberOrgIds.length - 1)
  })

  test('Should build a get by id request', () => {
    expect(parsedExample('get-by-id')).toEqual({
      id: '674a1b2c3d4e5f6789012346'
    })
  })

  test('Should build a scheme list request with years and quarters', () => {
    expect(parsedExample('get-by-scheme')).toEqual({
      schemeOrgId: '674a1b2c3d4e5f6789012345',
      compliancePeriodYears: [2025, 2026],
      compliancePeriodQuarters: ['Quarter 1', 'Quarter 2']
    })
  })

  test('Should build a paginated member list request', () => {
    const body = parsedExample('get-by-member')

    expect(body.memberOrgId).toMatch(/^[0-9a-f]{24}$/)
    expect(body.compliancePeriodYears).toEqual([2025, 2026])
    expect(body.pageNumber).toBe(1)
    expect(body.pageSize).toBe(10)
    expect(body.returnCurrentOnly).toBe(false)
    expect(body.schemeOrgId).toBeUndefined()
  })
})
