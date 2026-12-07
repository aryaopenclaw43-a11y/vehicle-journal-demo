-- Work order 6, G2: a prepared figure is current when the fingerprint of its inputs is unchanged (timestamps on tags move without any real change).
alter table journal.prepared add column fingerprint text;
