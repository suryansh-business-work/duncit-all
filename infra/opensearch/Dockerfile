# OpenSearch with the ICU analyzer, which is what reads Hindi and Hinglish as one
# word (server/src/services/search/search.mapping.ts). Both halves are pinned: the
# plugin installer refuses a plugin built for any other version.
FROM opensearchproject/opensearch:3.10.1
RUN /usr/share/opensearch/bin/opensearch-plugin install --batch analysis-icu
