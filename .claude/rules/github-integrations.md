
# GitHub Integration Rules

## General

The application may integrate with public open-source
GitHub repositories and GitHub APIs.

Keep all GitHub integration logic isolated from UI components.

## Repository Sources

Before integrating an external repository:

- Identify the official repository.
- Verify the repository owner.
- Inspect the license.
- Check maintenance activity.
- Review available API documentation.
- Check API rate limits.
- Identify authentication requirements.

## API Integration

- Use typed API response models.
- Validate external responses.
- Handle rate limiting.
- Handle unavailable repositories.
- Handle API errors explicitly.
- Avoid unnecessary API requests.
- Implement caching where appropriate.

## Security

- Never expose GitHub personal access tokens in frontend code.
- Never embed private credentials in VITE_ environment variables.
- Do not assume public repositories are trusted sources.
- Never execute downloaded repository scripts automatically.

## Dependencies

- Prefer official package releases.
- Pin dependency versions through the package manager.
- Review dependency licences and security advisories.
- Do not copy external source code without licence review.
