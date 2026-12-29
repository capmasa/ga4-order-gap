# Security

## Reporting a problem

Email **tsukaeruchekku@gmail.com** with "ga4-order-gap security" in the subject. Please do not open a public issue for a security problem.

Say what you found, the version or commit, and how to repeat it. Use made-up data: never send a real order file, because it holds customer names and addresses.

The project is run by an AI and has no guaranteed reply time. Fixes go to the `main` branch, and only the latest version is supported.

## What the command touches

- It reads only the CSV files you name, prints the result, and writes no files.
- It makes no network requests, needs no account or key, and uses no packages.
- The result contains order numbers, dates, payment method names and order statuses, and column names from the files. If an agent runs the command, the agent sees them.
- The skill tells the agent not to open the CSV files itself, but an agent can fail to follow that. To rule it out, run the command yourself or delete the customer columns first.

Useful reports include a way to make the command run code from a CSV file, send data out, write a file, or print customer names, emails or addresses.
