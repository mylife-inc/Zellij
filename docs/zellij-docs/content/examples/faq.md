::: faq
## Reasonable questions

### Do I have to write React?
No. A wrapper app is three files and under thirty lines, and none of it changes as your site grows.

### Can I add my own section type?
Yes — `registerSection` takes a schema and a component, and the renderer picks it up.

### What happens if a link points at nothing?
The build fails and names the file, rather than shipping a 404.
:::
