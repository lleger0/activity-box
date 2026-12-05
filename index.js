require('dotenv').config()

const { Toolkit } = require('actions-toolkit')
const { MAX_LINES, MAX_LENGTH } = require('gist-box')

const capitalize = str => str.slice(0, 1).toUpperCase() + str.slice(1)
const truncate = str =>
  str.length <= MAX_LENGTH ? str : str.slice(0, MAX_LENGTH - 3) + '...'

const serializers = {
  IssueCommentEvent: item =>
    `🗣 Commented on #${item.payload.issue.number} in ${item.repo.name}`,
  IssuesEvent: item =>
    `❗️ ${capitalize(item.payload.action)} issue #${item.payload.issue.number} in ${item.repo.name}`,
  PullRequestEvent: item => {
    const emoji = item.payload.action === 'opened' ? '💪' : '❌'
    const line = item.payload.pull_request.merged
      ? '🎉 Merged'
      : `${emoji} ${capitalize(item.payload.action)}`
    return `${line} PR #${item.payload.pull_request.number} in ${item.repo.name}`
  }
}

Toolkit.run(
  async tools => {
    const { GIST_ID, GH_USERNAME } = process.env

    // Get activity and build the gist content first.
    tools.log.debug(`Getting activity for ${GH_USERNAME}`)
    const events = await tools.github.activity.listPublicEventsForUser({
      username: GH_USERNAME,
      per_page: 100
    })
    tools.log.debug(
      `Activity for ${GH_USERNAME}, ${events.data.length} events found.`
    )

    const content = events.data
      .filter(event => Object.prototype.hasOwnProperty.call(serializers, event.type))
      .slice(0, MAX_LINES)
      .map(item => serializers[item.type](item))
      .map(truncate)
      .join('\n')

    // Then update the existing gist file.
    try {
      tools.log.debug(`Updating Gist ${GIST_ID}`)

      const gist = await tools.github.gists.get({ gist_id: GIST_ID })
      const filename = Object.keys(gist.data.files || {})[0]

      if (!filename) {
        throw new Error(`Gist ${GIST_ID} has no files`)
      }

      await tools.github.gists.update({
        gist_id: GIST_ID,
        files: { [filename]: { content } }
      })

      tools.exit.success('Gist updated!')
    } catch (err) {
      tools.log.debug('Error getting or updating the Gist:')
      return tools.exit.failure(err)
    }
  },
  {
    event: ['schedule', 'workflow_dispatch'],
    secrets: ['GITHUB_TOKEN', 'GH_USERNAME', 'GIST_ID']
  }
)
