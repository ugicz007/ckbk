-- Add Fio Bank institution
alter type pfm.institution_enum add value if not exists 'fio';

-- Add Fio as transaction source
alter type pfm.transaction_source_enum add value if not exists 'fio';
