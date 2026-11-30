terraform {
  required_version = ">= 1.6.0"

  required_providers {
    tls = {
      source  = "hashicorp/tls"
      version = "~> 4.0"
    }
  }
}

# No Atlas provider: the Duncit servers use the self-hosted MongoDB on the host
# (infra/mongo/README.md), so the new host needs no Atlas access-list entry.
